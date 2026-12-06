import { useCallback, useState } from 'react';
import type { Member } from '../api/types';
import AddMemberForm from '../components/AddMemberForm';
import MemberCard, { type CardResult } from '../components/MemberCard';
import MemberSearch from '../components/MemberSearch';
import TodayPanel from '../components/TodayPanel';
import { formatEuro, formatTime } from '../format';
import { useToday } from '../hooks/useToday';
import { t } from '../strings';

interface Props {
  onLogout: () => void;
}

type View = { kind: 'search' } | { kind: 'member'; member: Member } | { kind: 'add'; name: string };

function resultNotice({ member, entry, payment }: CardResult): string {
  if (entry && payment) {
    return t.notice.checkedInAndPaid(member.name, formatEuro(payment.amount), formatTime(entry.timestamp));
  }
  if (payment) return t.notice.paid(member.name, formatEuro(payment.amount));
  return t.notice.checkedIn(member.name, formatTime(entry!.timestamp));
}

export default function HomePage({ onLogout }: Props) {
  const [view, setView] = useState<View>({ kind: 'search' });
  const [notice, setNotice] = useState<string | null>(null);
  const today = useToday();

  const backToSearch = useCallback(() => setView({ kind: 'search' }), []);

  const selectMember = (member: Member) => {
    setNotice(null);
    setView({ kind: 'member', member });
  };

  return (
    <div className="layout">
      <header className="topbar">
        <strong>{t.appName}</strong>
        <button className="button" onClick={onLogout}>
          {t.home.logout}
        </button>
      </header>
      <main className="content home-grid">
        <div className="workspace">
          {notice && (
            <p className="notice" role="status">
              ✓ {notice}
            </p>
          )}

          {view.kind === 'search' && (
            <MemberSearch
              checkedIn={today.checkedIn}
              onSelect={selectMember}
              onAddNew={(name) => {
                setNotice(null);
                setView({ kind: 'add', name });
              }}
            />
          )}

          {view.kind === 'member' && (
            <MemberCard
              key={view.member.id}
              member={view.member}
              checkedInAt={today.checkedIn.get(view.member.id)}
              onCancel={backToSearch}
              onDone={(result) => {
                setNotice(resultNotice(result));
                setView({ kind: 'search' });
                today.refresh();
              }}
            />
          )}

          {view.kind === 'add' && (
            <AddMemberForm
              initialName={view.name}
              onCancel={backToSearch}
              onSelectExisting={selectMember}
              onCreated={(member) => {
                setView({ kind: 'member', member });
                setNotice(t.notice.memberCreated(member.name));
              }}
            />
          )}
        </div>
        <TodayPanel data={today.data} error={today.error} onChanged={today.refresh} />
      </main>
    </div>
  );
}
