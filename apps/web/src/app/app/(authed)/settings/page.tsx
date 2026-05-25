import {
  AlertTriangle,
  KeyRound,
  Palette,
  Sliders,
  User as UserIcon,
} from "lucide-react";
import { ProfileSection } from "./_components/profile-section";
import { DefaultsSection } from "./_components/defaults-section";
import { KeysSection } from "./_components/keys-section";
import { ThemeSection } from "./_components/theme-section";
import { DangerZone } from "./_components/danger-zone";

export const dynamic = "force-dynamic";

const NAV = [
  { id: "profile", label: "Profile", icon: UserIcon },
  { id: "defaults", label: "Defaults", icon: Sliders },
  { id: "keys", label: "API keys", icon: KeyRound },
  { id: "appearance", label: "Appearance", icon: Palette },
  { id: "danger", label: "Danger zone", icon: AlertTriangle },
] as const;

export default function SettingsPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 md:px-8 md:py-10">
      <header className="mb-8">
        <p className="text-xs font-medium uppercase tracking-widest text-muted">
          Settings
        </p>
        <h1 className="mt-1 text-balance text-2xl font-semibold leading-tight md:text-3xl">
          Твой профиль и предпочтения
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          Профиль, дефолты для подбора материалов, API-ключи и тема. Все
          изменения сохраняются автоматически.
        </p>
      </header>

      <div className="grid gap-10 lg:grid-cols-[200px_1fr]">
        <nav
          aria-label="Settings sections"
          className="hidden lg:sticky lg:top-6 lg:block lg:self-start"
        >
          <ul className="space-y-0.5 text-sm">
            {NAV.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.id}>
                  <a
                    href={`#${item.id}`}
                    className="flex h-8 items-center gap-2 rounded-md px-2 text-muted transition hover:bg-card hover:text-foreground"
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {item.label}
                  </a>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="min-w-0 space-y-10">
          <SettingsSection
            id="profile"
            icon={<UserIcon className="h-4 w-4" />}
            title="Profile"
            description="Имя и email — используются в приветствии и подписи аккаунта."
          >
            <ProfileSection />
          </SettingsSection>

          <SettingsSection
            id="defaults"
            icon={<Sliders className="h-4 w-4" />}
            title="Default filters"
            description="Подставляются при создании каждого нового workspace. Можно переопределить на странице создания."
          >
            <DefaultsSection />
          </SettingsSection>

          <SettingsSection
            id="keys"
            icon={<KeyRound className="h-4 w-4" />}
            title="API keys"
            description="YouTube + Brave обязательны для поиска. Anthropic — опционально, для AI-резюме."
          >
            <KeysSection />
          </SettingsSection>

          <SettingsSection
            id="appearance"
            icon={<Palette className="h-4 w-4" />}
            title="Appearance"
            description="Тема и язык интерфейса."
          >
            <ThemeSection />
          </SettingsSection>

          <SettingsSection
            id="danger"
            icon={<AlertTriangle className="h-4 w-4" />}
            title="Danger zone"
            description="Действия, которые нельзя откатить. Email-подтверждение обязательно."
            danger
          >
            <DangerZone />
          </SettingsSection>
        </div>
      </div>
    </div>
  );
}

function SettingsSection({
  id,
  icon,
  title,
  description,
  children,
  danger,
}: {
  id: string;
  icon: React.ReactNode;
  title: string;
  description: string;
  children: React.ReactNode;
  danger?: boolean;
}) {
  return (
    <section id={id} className="scroll-mt-20">
      <header className="mb-4 flex items-start gap-3">
        <span
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md ${
            danger
              ? "bg-red-500/10 text-red-600 dark:text-red-400"
              : "bg-accent/10 text-accent"
          }`}
        >
          {icon}
        </span>
        <div>
          <h2 className="text-base font-semibold">{title}</h2>
          <p className="mt-0.5 text-xs text-muted">{description}</p>
        </div>
      </header>
      <div
        className={`rounded-xl border bg-card p-5 md:p-6 ${
          danger ? "border-red-500/20" : "border-border"
        }`}
      >
        {children}
      </div>
    </section>
  );
}
