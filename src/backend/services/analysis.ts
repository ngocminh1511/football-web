import "server-only";
import { isHandicap, type Provider, type Selection } from "@/shared/constants";
import type { AnalyzeRequest } from "@/shared/schemas";
import type { AnalyzeResponse, MatchDetail, PromptItem } from "@/shared/types";
import { findAnalysisByHash, insertAnalysis } from "../db/analyses";
import { replaceAiPicks, type PickInsert } from "../db/picks";
import { getPromptVersion, listPrompts } from "../db/prompts";
import { AiError, fillPrompt, placeholderValues, runAnalysis, type AnalysisInput } from "../ai";
import { toIsportsHandicap } from "../calc/odds";
import { HttpError } from "../security/auth";
import { sha256 } from "../security/crypto";
import { getMatchDetail, standingSummary } from "./match-detail";
import { toSummary } from "./analysis-history";
import { getAppSettings } from "./settings";
import { requireProviderKey } from "./api-keys";

/** Prompt dùng cho trận: prompt riêng của giải nếu có, không thì prompt mặc định. */
function choosePrompt(prompts: PromptItem[], leagueId: number | null): PromptItem | null {
  return prompts.find((p) => leagueId !== null && p.league_id === leagueId) ?? prompts.find((p) => p.is_default) ?? prompts[0] ?? null;
}

/** Bước 1–2: lấy đủ dữ liệu, ghi phần thiếu, đóng băng và tính xác suất. */
export function buildInput(d: MatchDetail): AnalysisInput {
  const m = d.match;
  const missing: string[] = [];
  const note = (label: string, s: { missing: string | null; data: unknown }) => {
    if (s.data === null) missing.push(`${label}: ${s.missing ?? "không có"}`);
  };
  note("Kèo", d.odds);
  note("Phong độ", d.form);
  note("Đối đầu", d.h2h);
  note("Chỉ số", d.stats);
  note("Đội hình", d.lineups);
  note("Chấn thương, treo giò", d.injuries);
  note("Bảng xếp hạng", d.standings);

  const odds = d.odds.data ?? [];
  const st = d.stats.data;
  const homeStats = st && st.home.matches > 0 ? st.home : null;
  const awayStats = st && st.away.matches > 0 ? st.away : null;
  const league = st?.league ?? { matches: 0, goalsHome: null, goalsAway: null, xgPerTeam: null, cornersHome: null, cornersAway: null };
  // Cùng con số đã hiện ở tab Xác suất (tính bằng code, trước khi gọi AI).
  const probabilities = d.probabilities;

  return {
    match: {
      id: m.id,
      league: m.league_name,
      kickoffUtc: m.kickoff_utc,
      home: m.home_name,
      away: m.away_name,
      neutral: m.neutral,
      round: m.round,
      location: m.location,
    },
    odds,
    league,
    homeStats,
    awayStats,
    form: d.form.data
      ? {
          home: [...d.form.data.home.league, ...d.form.data.home.other].slice(0, 5),
          away: [...d.form.data.away.league, ...d.form.data.away.other].slice(0, 5),
        }
      : null,
    h2h: d.h2h.data,
    lineups: d.lineups.data,
    injuries: d.injuries.data,
    motivation: { homeRank: m.home_rank, awayRank: m.away_rank, standing: standingSummary(d.standings.data, m) },
    weather: { weather: m.weather, temperature: m.temperature },
    probabilities,
    missing,
  };
}

export async function analyzeMatch(matchId: number, req: AnalyzeRequest): Promise<AnalyzeResponse> {
  const settings = await getAppSettings();
  const provider: Provider = req.provider ?? settings.defaultProvider;
  const model = (req.model ?? (provider === "claude" ? settings.claudeModel : settings.geminiModel)).trim();
  if (!model) throw new HttpError(400, `Chưa có tên model ${provider}. Điền trong Cài đặt.`);

  const detail = await getMatchDetail(matchId);
  let promptId: string | null;
  let promptVersionId: string;
  let template: string;
  if (req.promptVersionId) {
    const v = await getPromptVersion(req.promptVersionId);
    if (!v) throw new HttpError(404, "Không tìm thấy phiên bản prompt.");
    promptId = v.prompt_id;
    promptVersionId = v.id;
    template = v.content;
  } else {
    const p = choosePrompt(await listPrompts(), detail.match.league_id);
    if (!p) throw new HttpError(400, "Chưa có prompt nào. Tạo prompt ở trang Cài đặt.");
    promptId = p.id;
    promptVersionId = p.latest.id;
    template = p.latest.content;
  }

  const input = buildInput(detail);
  const prompt = fillPrompt(template, placeholderValues(input));
  if (req.preview) {
    return { preview: { prompt, missing: input.missing, promptVersionId, provider, model } };
  }

  // Cùng dữ liệu, prompt và model thì trả kết quả cũ.
  const hash = sha256(JSON.stringify({ provider, model, promptVersionId, prompt }));
  if (!req.force) {
    const old = await findAnalysisByHash(hash);
    if (old) return { analysis: toSummary(old), cached: true };
  }

  const apiKey = await requireProviderKey(provider);
  try {
    const r = await runAnalysis({ provider, apiKey, model, prompt, odds: input.odds });
    const row = await insertAnalysis({
      match_id: matchId,
      provider,
      model: r.model,
      prompt_version_id: promptVersionId,
      input,
      input_hash: hash,
      prompt_text: prompt,
      output: r.output,
      error: null,
    });

    // Chỉ nhận định tạo trước giờ bóng lăn mới được tính hiệu quả.
    if (Date.now() < Date.parse(detail.match.kickoff_utc)) {
      const picks: PickInsert[] = r.output.markets
        .filter((x) => x.pick !== "skip" && x.line !== null && x.price !== null)
        .map((x) => ({
          match_id: matchId,
          analysis_id: row.id,
          prompt_id: promptId,
          source: provider,
          market: x.market,
          selection: x.pick as Selection,
          line: isHandicap(x.market) ? toIsportsHandicap(x.line)! : x.line!,
          price: x.price!,
          confidence: x.confidence,
          note: null,
          kickoff_utc: detail.match.kickoff_utc,
          league_id: detail.match.league_id,
        }));
      await replaceAiPicks(picks, matchId, provider, promptId);
    }
    return { analysis: toSummary(row), cached: false };
  } catch (e) {
    if (e instanceof AiError) {
      await insertAnalysis({
        match_id: matchId,
        provider,
        model,
        prompt_version_id: promptVersionId,
        input,
        input_hash: hash,
        prompt_text: prompt,
        output: null,
        error: e.message,
      });
      throw new HttpError(502, e.message);
    }
    throw e;
  }
}
