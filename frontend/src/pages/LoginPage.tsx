import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bot, KeyRound, Mail, Phone, ShieldCheck, User } from "lucide-react";
import { useAuth } from "../store/AuthContext";
import { useToast } from "../components/ui/toast";
import { Spinner } from "../components/ui/Spinner";

// 页面模式：登录 / 注册
type Mode = "login" | "register";
// 登录账号类型：后端支持三种方式（见 get_user_by_identifier）
type AccountType = "username" | "phone" | "email";

export default function LoginPage() {
  const { login, register } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [mode, setMode] = useState<Mode>("login");
  const [accountType, setAccountType] = useState<AccountType>("username"); // 仅登录页用于切换输入提示，接口统一收 username 字段
  const [loading, setLoading] = useState(false);

  const [form, setForm] = useState({
    account: "",
    password: "",
    nickname: "",
    phone: "",
    email: "",
  });

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((p) => ({ ...p, [k]: e.target.value }));

  // 提交登录/注册：模式不同调不同接口，成功后统一跳转首页（注册接口会自动登录）
  const submit = async () => {
    if (!form.account.trim() || !form.password) {
      showToast("请填写账号和密码", "error");
      return;
    }
    setLoading(true);
    try {
      if (mode === "login") {
        await login(form.account.trim(), form.password);
        showToast("欢迎回来！", "success");
      } else {
        await register({
          username: form.account.trim(),
          password: form.password,
          nickname: form.nickname.trim(),
          phone: form.phone.trim(),
          email: form.email.trim(),
        });
        showToast("注册成功，已自动登录", "success");
      }
      navigate("/");
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (e: any) {
      showToast(e.message, "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-br from-[#1E1B4B] via-[#312E81] to-[#5B21B6] px-4">
      {/* 装饰光斑 */}
      <div className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-primary-500/30 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 -right-24 h-96 w-96 rounded-full bg-accent-500/25 blur-3xl" />

      <div className="relative w-full max-w-md animate-fade-in-up">
        {/* Logo 区 */}
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-white/10 backdrop-blur-xl shadow-glow ring-1 ring-white/20">
            <Bot className="h-8 w-8 text-white" />
          </div>
          <h1 className="text-2xl font-semibold tracking-wide text-white">星辰智能客服</h1>
          <p className="mt-1.5 text-sm text-indigo-200">企业级 AI 智能客服平台 · RAG 驱动的知识问答</p>
        </div>

        {/* 卡片 */}
        <div className="rounded-2xl border border-white/20 bg-white/10 p-6 shadow-2xl backdrop-blur-2xl">
          {/* 模式切换 */}
          <div className="mb-6 flex rounded-xl bg-white/10 p-1">
            {(["login", "register"] as Mode[]).map((m) => (
              <button
                key={m}
                onClick={() => setMode(m)}
                className={`flex-1 rounded-lg py-2 text-sm font-medium transition-all cursor-pointer ${
                  mode === m ? "bg-white text-primary-700 shadow" : "text-indigo-100 hover:text-white"
                }`}
              >
                {m === "login" ? "登 录" : "注 册"}
              </button>
            ))}
          </div>

          {mode === "login" && (
            <>
              <div className="mb-4 grid grid-cols-3 gap-1.5">
                {(
                  [
                    ["username", "用户名", User],
                    ["phone", "手机号", Phone],
                    ["email", "邮箱", Mail],
                  ] as const
                ).map(([key, label, Icon]) => (
                  <button
                    key={key}
                    onClick={() => setAccountType(key)}
                    className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-xs transition-colors cursor-pointer ${
                      accountType === key ? "bg-primary-500/30 text-white ring-1 ring-primary-300/50" : "text-indigo-200 hover:bg-white/10"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {label}
                  </button>
                ))}
              </div>
              <div className="space-y-3">
                <div className="flex items-center gap-2 rounded-xl bg-white/10 px-3.5 py-2.5 ring-1 ring-white/10 focus-within:ring-primary-300/60">
                  <User className="h-4 w-4 text-indigo-200" />
                  <input
                    value={form.account}
                    onChange={set("account")}
                    placeholder="用户名 / 手机号 / 邮箱"
                    className="w-full bg-transparent text-sm text-white outline-none placeholder:text-indigo-200/60"
                  />
                </div>
                <div className="flex items-center gap-2 rounded-xl bg-white/10 px-3.5 py-2.5 ring-1 ring-white/10 focus-within:ring-primary-300/60">
                  <KeyRound className="h-4 w-4 text-indigo-200" />
                  <input
                    type="password"
                    value={form.password}
                    onChange={set("password")}
                    placeholder="密码"
                    className="w-full bg-transparent text-sm text-white outline-none placeholder:text-indigo-200/60"
                    onKeyDown={(e) => e.key === "Enter" && submit()}
                  />
                </div>
              </div>
            </>
          )}

          {mode === "register" && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 rounded-xl bg-white/10 px-3.5 py-2.5 ring-1 ring-white/10 focus-within:ring-primary-300/60">
                <User className="h-4 w-4 text-indigo-200" />
                <input
                  value={form.account}
                  onChange={set("account")}
                  placeholder="用户名（2-32 位）"
                  className="w-full bg-transparent text-sm text-white outline-none placeholder:text-indigo-200/60"
                />
              </div>
              <div className="flex items-center gap-2 rounded-xl bg-white/10 px-3.5 py-2.5 ring-1 ring-white/10 focus-within:ring-primary-300/60">
                <KeyRound className="h-4 w-4 text-indigo-200" />
                <input
                  type="password"
                  value={form.password}
                  onChange={set("password")}
                  placeholder="密码（至少 6 位）"
                  className="w-full bg-transparent text-sm text-white outline-none placeholder:text-indigo-200/60"
                />
              </div>
              <div className="flex items-center gap-2 rounded-xl bg-white/10 px-3.5 py-2.5 ring-1 ring-white/10 focus-within:ring-primary-300/60">
                <User className="h-4 w-4 text-indigo-200" />
                <input
                  value={form.nickname}
                  onChange={set("nickname")}
                  placeholder="昵称（选填）"
                  className="w-full bg-transparent text-sm text-white outline-none placeholder:text-indigo-200/60"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="flex items-center gap-2 rounded-xl bg-white/10 px-3.5 py-2.5 ring-1 ring-white/10 focus-within:ring-primary-300/60">
                  <Phone className="h-4 w-4 text-indigo-200" />
                  <input
                    value={form.phone}
                    onChange={set("phone")}
                    placeholder="手机号（选填）"
                    className="w-full bg-transparent text-sm text-white outline-none placeholder:text-indigo-200/60"
                  />
                </div>
                <div className="flex items-center gap-2 rounded-xl bg-white/10 px-3.5 py-2.5 ring-1 ring-white/10 focus-within:ring-primary-300/60">
                  <Mail className="h-4 w-4 text-indigo-200" />
                  <input
                    value={form.email}
                    onChange={set("email")}
                    placeholder="邮箱（选填）"
                    className="w-full bg-transparent text-sm text-white outline-none placeholder:text-indigo-200/60"
                  />
                </div>
              </div>
            </div>
          )}

          <button onClick={submit} disabled={loading} className="btn-primary mt-6 w-full !py-3">
            {loading ? <Spinner className="h-4 w-4" /> : null}
            {mode === "login" ? "登录" : "注册并登录"}
          </button>
        </div>

        {/* 演示账号 */}
        <div className="mt-5 flex items-center justify-center gap-2 text-xs text-indigo-200/80">
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>演示账号：admin / admin123（管理员）· demo / demo123（用户）</span>
        </div>
        <p className="mt-3 text-center text-xs text-indigo-200/50">
          登录即表示同意《服务协议》与《隐私政策》
        </p>
      </div>
    </div>
  );
}
