import { t } from '../strings';

interface Props {
  onLogout: () => void;
}

export default function HomePage({ onLogout }: Props) {
  return (
    <div className="layout">
      <header className="topbar">
        <strong>{t.appName}</strong>
        <button className="button" onClick={onLogout}>
          {t.home.logout}
        </button>
      </header>
      <main className="content">
        <p className="muted">{t.home.placeholder}</p>
      </main>
    </div>
  );
}
