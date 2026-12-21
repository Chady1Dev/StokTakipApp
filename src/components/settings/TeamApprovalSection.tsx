import { useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import type { MemberRole, MemberStatus, StoreMemberProfile } from '../../types/inventory';

const QUICK_STAFF_NAMES = ['Sefa', 'Gül'];

export interface TeamApprovalSectionProps {
  members: StoreMemberProfile[];
  currentUserId: string;
  loading: boolean;
  onRefresh: () => Promise<void>;
  onUpdateMember: (params: {
    targetUserId: string;
    status: MemberStatus;
    staffName?: string | null;
    storeCode?: string | null;
    role?: MemberRole | null;
  }) => Promise<{ ok: boolean; member?: StoreMemberProfile; error?: string }>;
}

function formatMemberDate(iso: string): string {
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) {
      return '';
    }
    return dt.toLocaleDateString('tr-TR', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function getStatusBadge(status: MemberStatus): { label: string; className: string } {
  switch (status) {
    case 'approved':
      return {
        label: 'Onaylı',
        className: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300',
      };
    case 'pending':
      return {
        label: 'Bekliyor',
        className: 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300',
      };
    case 'rejected':
      return {
        label: 'Reddedildi',
        className: 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300',
      };
    case 'disabled':
      return {
        label: 'Pasif',
        className: 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300',
      };
  }
}

export function TeamApprovalSection({
  members,
  currentUserId,
  loading,
  onRefresh,
  onUpdateMember,
}: TeamApprovalSectionProps) {
  const [staffDrafts, setStaffDrafts] = useState<Record<string, string>>({});
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<{
    userId: string;
    status: 'rejected' | 'disabled';
  } | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  const pendingMembers = members.filter((m) => m.status === 'pending');
  const otherMembers = members.filter((m) => m.status !== 'pending');

  const getDraft = (member: StoreMemberProfile): string => {
    if (Object.prototype.hasOwnProperty.call(staffDrafts, member.userId)) {
      return staffDrafts[member.userId];
    }
    return member.staffName ?? member.fullName ?? '';
  };

  const setDraft = (userId: string, value: string) => {
    setStaffDrafts((prev) => ({ ...prev, [userId]: value }));
  };

  const clearDraft = (userId: string) => {
    setStaffDrafts((prev) => {
      if (!Object.prototype.hasOwnProperty.call(prev, userId)) {
        return prev;
      }
      const next = { ...prev };
      delete next[userId];
      return next;
    });
  };

  const handleAction = async (
    member: StoreMemberProfile,
    nextStatus: MemberStatus,
    overrideStaffName?: string,
    reason: 'status' | 'rename' = 'status'
  ) => {
    if (busyUserId) {
      return;
    }
    const nextStaff = (overrideStaffName ?? getDraft(member)).trim();
    if ((nextStatus === 'approved' || reason === 'rename') && !nextStaff) {
      setFeedback({
        ok: false,
        message: 'Onaylamadan önce bir danışman adı seçin veya yazın (örn: Sefa, Gül).',
      });
      return;
    }

    setBusyUserId(member.userId);
    setFeedback(null);
    setConfirmAction(null);
    try {
      const res = await onUpdateMember({
        targetUserId: member.userId,
        status: nextStatus,
        staffName: nextStaff || null,
      });
      if (!res.ok) {
        setFeedback({
          ok: false,
          message: res.error ?? 'Üye güncellenemedi.',
        });
        return;
      }
      clearDraft(member.userId);
      const label =
        reason === 'rename'
          ? `${member.email} danışman adı "${nextStaff}" olarak güncellendi.`
          : nextStatus === 'approved'
            ? `${member.email} onaylandı (${nextStaff}).`
            : nextStatus === 'rejected'
              ? `${member.email} başvurusu reddedildi.`
              : `${member.email} pasife alındı.`;
      setFeedback({ ok: true, message: label });
    } finally {
      setBusyUserId(null);
    }
  };

  const handleSaveStaffName = async (member: StoreMemberProfile) => {
    const nextStaff = getDraft(member).trim();
    if (!nextStaff) {
      setFeedback({ ok: false, message: 'Danışman adı boş bırakılamaz.' });
      return;
    }
    await handleAction(member, member.status, nextStaff, 'rename');
  };

  return (
    <section
      aria-label="Ekip ve Başvurular"
      className="rounded-3xl bg-white dark:bg-[#131A2A] border border-slate-200/80 dark:border-slate-800 p-4 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.06)] space-y-3.5"
    >
      {/* Başlık */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-9 h-9 rounded-2xl bg-[#E8ECFA] dark:bg-blue-500/20 text-[#1428A0] dark:text-blue-300 flex items-center justify-center shrink-0">
            <Users className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-slate-50 truncate">
                Ekip &amp; Başvurular
              </h2>
              {pendingMembers.length > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-extrabold tabular-nums">
                  {pendingMembers.length}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              Süper Admin onay ve danışman eşleştirme paneli
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void onRefresh()}
          disabled={loading || Boolean(busyUserId)}
          aria-label="Ekip listesini yenile"
          className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-[#1B2438] text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0 active:scale-95 transition-transform disabled:opacity-60"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {feedback && (
        <div
          role={feedback.ok ? 'status' : 'alert'}
          className={`rounded-2xl px-3 py-2 flex items-start gap-2 text-xs font-bold border ${
            feedback.ok
              ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
              : 'bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300'
          }`}
        >
          {feedback.ok ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Onay Bekleyen Başvurular */}
      <div className="space-y-2">
        <h3 className="text-[11px] font-extrabold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          Onay Bekleyen Başvurular ({pendingMembers.length})
        </h3>

        {pendingMembers.length === 0 ? (
          <div className="rounded-2xl bg-slate-50 dark:bg-[#1B2438]/60 border border-slate-200/70 dark:border-slate-700/60 px-3.5 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400">
            Şu anda onay bekleyen yeni başvuru yok.
          </div>
        ) : (
          <div className="space-y-2.5">
            {pendingMembers.map((member) => {
              const draft = getDraft(member);
              const isBusy = busyUserId === member.userId;
              return (
                <div
                  key={member.userId}
                  className="rounded-2xl bg-amber-50/70 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-500/30 p-3 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-slate-900 dark:text-slate-50 truncate">
                        {member.fullName || member.email}
                      </p>
                      <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 truncate">
                        {member.email}
                      </p>
                      <p className="text-[10px] font-bold text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        Mağaza: {member.storeCode}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <span className="px-2 py-0.5 rounded-full bg-white/90 dark:bg-[#131A2A] border border-slate-200/80 dark:border-slate-700 text-[10px] font-extrabold text-slate-700 dark:text-slate-200">
                        {member.authProvider === 'google' ? 'Google' : 'E-posta'}
                      </span>
                      <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                        {formatMemberDate(member.createdAt)}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-[10px] font-bold text-slate-600 dark:text-slate-300">
                      Danışman eşleştirmesi (eski geçmiş bu isme bağlanır)
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {QUICK_STAFF_NAMES.map((name) => {
                        const selected = draft.trim().toLocaleLowerCase('tr-TR') === name.toLocaleLowerCase('tr-TR');
                        return (
                          <button
                            key={name}
                            type="button"
                            onClick={() => setDraft(member.userId, name)}
                            className={`px-2.5 py-1 rounded-xl text-[11px] font-extrabold border transition-colors ${
                              selected
                                ? 'bg-[#1428A0] dark:bg-[#2962FF] text-white border-transparent'
                                : 'bg-white dark:bg-[#131A2A] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                            }`}
                          >
                            {name}
                          </button>
                        );
                      })}
                      <input
                        type="text"
                        maxLength={80}
                        aria-label={`${member.email} için danışman adı`}
                        value={draft}
                        onChange={(e) => setDraft(member.userId, e.target.value)}
                        placeholder="Özel isim..."
                        className="flex-1 min-w-[110px] min-h-[38px] px-2.5 rounded-xl bg-white dark:bg-[#131A2A] border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                      />
                    </div>
                  </div>

                  {confirmAction?.userId === member.userId && confirmAction.status === 'rejected' ? (
                    <div className="rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 p-2.5 space-y-2">
                      <p className="text-[11px] font-bold text-rose-800 dark:text-rose-200 text-center">
                        Bu başvuruyu reddetmek istediğinize emin misiniz?
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmAction(null)}
                          className="min-h-[38px] rounded-xl bg-white dark:bg-[#131A2A] border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200"
                        >
                          Vazgeç
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleAction(member, 'rejected')}
                          className="min-h-[38px] rounded-xl bg-rose-600 text-white text-xs font-extrabold disabled:opacity-60"
                        >
                          Evet, Reddet
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleAction(member, 'approved')}
                        className="min-h-[42px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 active:scale-95 transition-transform disabled:opacity-60"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>Onayla</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setConfirmAction({ userId: member.userId, status: 'rejected' })}
                        className="min-h-[42px] px-3 rounded-xl bg-rose-50 dark:bg-rose-500/20 border border-rose-200 dark:border-rose-500/35 text-rose-700 dark:text-rose-300 text-xs font-extrabold flex items-center justify-center gap-1.5 active:scale-95 transition-transform disabled:opacity-60"
                      >
                        <UserX className="w-3.5 h-3.5" />
                        <span>Reddet</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Kayıtlı Ekip Üyeleri */}
      <div className="space-y-2 pt-1">
        <h3 className="text-[11px] font-extrabold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          Kayıtlı Ekip Üyeleri ({otherMembers.length})
        </h3>

        {otherMembers.length === 0 ? (
          <div className="rounded-2xl bg-slate-50 dark:bg-[#1B2438]/60 border border-slate-200/70 dark:border-slate-700/60 px-3.5 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400">
            {loading ? 'Ekip listesi yükleniyor...' : 'Henüz kayıtlı ekip üyesi bulunmuyor.'}
          </div>
        ) : (
        <div className="space-y-2">
          {otherMembers.map((member) => {
            const isSelf = member.userId === currentUserId;
            const isLegacy = member.email.toLowerCase().endsWith('@teknosa.app');
            const isBusy = busyUserId === member.userId;
            const statusBadge = getStatusBadge(member.status);
            const draft = getDraft(member);
            const draftChanged = draft.trim() !== (member.staffName ?? '').trim();
            const isConfirmingDisable =
              confirmAction?.userId === member.userId && confirmAction.status === 'disabled';

            return (
              <div
                key={member.userId}
                className="rounded-2xl bg-slate-50 dark:bg-[#1B2438]/70 border border-slate-200/70 dark:border-slate-700/70 p-3 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-xs font-extrabold text-slate-900 dark:text-slate-50 truncate">
                        {member.staffName || member.fullName || member.email}
                      </p>
                      {member.role === 'super_admin' && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-[#E8ECFA] dark:bg-blue-500/20 text-[#1428A0] dark:text-blue-300 text-[10px] font-extrabold">
                          <ShieldCheck className="w-2.5 h-2.5" />
                          Süper Admin
                        </span>
                      )}
                      {isSelf && (
                        <span className="px-1.5 py-0.5 rounded-full bg-blue-100 dark:bg-blue-500/25 text-[#1428A0] dark:text-blue-200 text-[10px] font-extrabold">
                          Sen
                        </span>
                      )}
                      {isLegacy && (
                        <span className="px-1.5 py-0.5 rounded-full bg-slate-200/80 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-[10px] font-extrabold">
                          Eski hesap
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                      {member.email}
                    </p>
                    <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 truncate mt-0.5">
                      {member.storeCode}
                    </p>
                  </div>

                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 ${statusBadge.className}`}
                  >
                    {statusBadge.label}
                  </span>
                </div>

                <div className="space-y-2">
                  <input
                    type="text"
                    maxLength={80}
                    aria-label={`${member.email} danışman adı`}
                    value={draft}
                    onChange={(e) => setDraft(member.userId, e.target.value)}
                    placeholder="Danışman adı"
                    className="w-full min-h-[38px] px-2.5 rounded-xl bg-white dark:bg-[#131A2A] border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-slate-100"
                  />

                  {isConfirmingDisable ? (
                    <div className="rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 p-2.5 space-y-2">
                      <p className="text-[11px] font-bold text-rose-800 dark:text-rose-200 text-center">
                        {member.staffName || member.email} hesabının erişimi durdurulsun mu?
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmAction(null)}
                          className="min-h-[38px] rounded-xl bg-white dark:bg-[#131A2A] border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200"
                        >
                          Vazgeç
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleAction(member, 'disabled')}
                          className="min-h-[38px] rounded-xl bg-rose-600 text-white text-xs font-extrabold disabled:opacity-60"
                        >
                          Evet, Pasife Al
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy || !draftChanged || !draft.trim()}
                        onClick={() => void handleSaveStaffName(member)}
                        className="flex-1 min-w-[96px] min-h-[38px] px-3 rounded-xl bg-[#1428A0] dark:bg-[#2962FF] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1 disabled:opacity-40"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Kaydet</span>
                      </button>

                      {!isSelf && (
                        member.status === 'approved' ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmAction({ userId: member.userId, status: 'disabled' })}
                            className="flex-1 min-w-[96px] min-h-[38px] px-3 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs font-extrabold disabled:opacity-50"
                          >
                            Pasife Al
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleAction(member, 'approved')}
                            className="flex-1 min-w-[96px] min-h-[38px] px-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold disabled:opacity-50"
                          >
                            Aktifleştir
                          </button>
                        )
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        )}
      </div>
    </section>
  );
}
