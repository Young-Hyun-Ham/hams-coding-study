export type SessionUser = {
  aiEnabled: boolean;
  aiChatType: "gpt" | null;
  aiLoginRequired: boolean;
  chatModel: string | null;
  aiError: string | null;
  id: string;
  email: string;
  loginId: string;
  nickname: string;
  birthDate: string | null;
  gender: "male" | "female" | "other" | "prefer_not_to_say" | null;
  serviceMemberships: Array<{
    serviceSiteId: string;
    clientId: string;
    serviceName: string;
    plan: "basic" | "standard" | "premium";
    monthlyPrice: number;
    joinedAt: string;
  }>;
};

export function aiStatusLabel(user: SessionUser) {
  return user.aiEnabled ? "AI ON" : "AI OFF";
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  const response = await fetch("/api/auth/me", {
    credentials: "same-origin",
    cache: "no-store",
  });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error("사용자 정보를 불러오지 못했습니다.");
  return (await response.json()).user;
}
