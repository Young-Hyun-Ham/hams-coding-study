import "server-only";
import {
  getSsoUserFromRequest,
  getSsoAccessTokenFromRequest,
} from "@hams-fam/sso-client/core";
import type { SessionUser } from "@/components/auth-query";
import { GenerationError } from "./ai-quiz-validation";

type Identity = NonNullable<ReturnType<typeof getSsoUserFromRequest>>;

export function gptConfig(request: Request, user: Identity) {
  if (user.provider === "dev-mock")
    throw new GenerationError(
      403,
      "mock_login",
      "GPT 퀴즈를 생성하려면 HAMS에 로그인하세요.",
    );
  if (!user.aiEnabled)
    throw new GenerationError(
      403,
      "ai_disabled",
      "HAMS 회원정보에서 AI 사용을 활성화하세요.",
    );
  if (user.aiChatType !== "gpt")
    throw new GenerationError(
      422,
      "gpt_required",
      "새 퀴즈는 GPT만 지원합니다. HAMS 회원정보에서 GPT를 선택하고 모델과 API 키를 등록한 뒤 다시 로그인하세요.",
    );
  const model = user.chatModel?.trim();
  if (!model || !/^gpt-[a-zA-Z0-9._:-]{1,124}$/.test(model))
    throw new GenerationError(
      422,
      "gpt_model",
      "HAMS 회원정보에서 구조화된 출력을 지원하는 GPT 모델을 선택하고 다시 로그인하세요.",
    );
  const token = getSsoAccessTokenFromRequest(request);
  if (!token)
    throw new GenerationError(
      401,
      "login_required",
      "GPT 생성 권한을 갱신하려면 HAMS에 다시 로그인하세요.",
    );
  return { model, token };
}
export async function sessionResponse(request: Request) {
  const identity = getSsoUserFromRequest(request);
  const headers = { "Cache-Control": "private, no-store" };
  if (!identity)
    return Response.json(
      { error: "authentication_required" },
      { status: 401, headers },
    );
  const {
    id,
    email,
    loginId,
    nickname,
    birthDate,
    gender,
    serviceMemberships,
    aiEnabled,
    aiChatType,
    chatModel,
  } = identity;
  const user: SessionUser = {
    id,
    email,
    loginId,
    nickname,
    birthDate,
    gender,
    serviceMemberships,
    aiEnabled,
    aiChatType: aiChatType === "gpt" ? "gpt" : null,
    chatModel: aiChatType === "gpt" ? chatModel : null,
    aiError: null,
    aiLoginRequired: false,
  };
  try {
    gptConfig(request, identity);
  } catch (e) {
    user.aiError =
      e instanceof GenerationError
        ? e.message
        : "GPT 사용 권한을 확인하지 못했습니다.";
    user.aiLoginRequired = e instanceof GenerationError && e.status === 401;
  }
  return Response.json({ user }, { headers });
}
