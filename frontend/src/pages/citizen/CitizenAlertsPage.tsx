import React, { useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { Bell, Check, CheckCircle2, Info, RefreshCw, ShieldAlert } from 'lucide-react';
import { RiskBadge } from '../../components/RiskBadge';
import { useAuth } from '../../context/AuthContext';
import { useVoiceLanguage } from '../../context/VoiceLanguageContext';
import { api, extractErrorMessage } from '../../services/api';
import { HealthAlert } from '../../types';

interface CitizenOutletContext {
  refreshUnreadAlerts?: () => void;
}

export const CitizenAlertsPage: React.FC = () => {
  const { user } = useAuth();
  const { language, t } = useVoiceLanguage();
  const outletCtx = useOutletContext<CitizenOutletContext | undefined>();
  const [alerts, setAlerts] = useState<HealthAlert[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [pushSmsNotice, setPushSmsNotice] = useState('');
  const [filter, setFilter] = useState<'all' | 'unread' | 'High' | 'Positive'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAlerts = async () => {
    setError(null);
    try {
      const res = await api.get<{
        items: HealthAlert[];
        unread_count: number;
        push_sms_status: string;
      }>('/citizen/alerts');
      setAlerts(res.data.items);
      setUnreadCount(res.data.unread_count);
      setPushSmsNotice(res.data.push_sms_status);
      outletCtx?.refreshUnreadAlerts?.();
    } catch (err) {
      setError(extractErrorMessage(err, t.citizen.alerts.loadError));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAlerts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const markAsRead = async (alertId: string) => {
    try {
      await api.patch(`/citizen/alerts/${alertId}/read`);
      setAlerts((prev) => prev.map((a) => (a.id === alertId ? { ...a, is_read: true } : a)));
      setUnreadCount((c) => Math.max(0, c - 1));
      outletCtx?.refreshUnreadAlerts?.();
    } catch {
      // ignore error
    }
  };

  const filtered = alerts.filter((a) => {
    if (filter === 'unread') return !a.is_read;
    if (filter === 'High') return a.severity === 'High';
    if (filter === 'Positive') return a.severity === 'Positive';
    return true;
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#183B36] flex items-center gap-2">
            <Bell className="h-6 w-6 text-[#0F766E] shrink-0" />
            <span>{t.citizen.alerts.title}</span>
          </h1>
          <p className="text-sm text-[#64748B]">{t.citizen.alerts.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {user?.municipality_name && (
            <span className="rounded-full border border-[#BFE3D8] bg-white px-3 py-1.5 text-xs font-semibold text-[#183B36]">
              {user.municipality_name}
            </span>
          )}
          <span className="rounded-full bg-[#EAF7F3] px-3 py-1.5 text-xs font-bold text-[#0F766E]">
            {unreadCount} {t.citizen.alerts.unreadSuffix}
          </span>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              loadAlerts();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCEEE8] bg-white px-3 py-2 text-xs font-semibold text-[#0F766E] hover:bg-[#EAF7F3]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {t.common.refresh}
          </button>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'all', label: t.citizen.alerts.tabAll },
          { id: 'unread', label: `${t.citizen.alerts.tabUnread} (${unreadCount})` },
          { id: 'High', label: t.citizen.alerts.tabHigh },
          { id: 'Positive', label: t.citizen.alerts.tabPositive },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id as typeof filter)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              filter === tab.id
                ? 'bg-[#0F766E] text-white'
                : 'border border-[#DCEEE8] bg-white text-[#64748B] hover:border-[#14B8A6]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-xl border border-[#F5C6C6] bg-[#FDF0F0] p-4 text-sm text-[#B93838]">
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-36 rounded-2xl bg-white border border-[#DCEEE8] animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-[#DCEEE8] bg-white p-8 text-center text-sm text-[#64748B]">
          {t.citizen.alerts.empty}
        </div>
      ) : (
        <div className="space-y-3.5">
          {filtered.map((alert) => {
            const borderTone =
              alert.severity === 'High'
                ? 'border-[#F5C6C6]'
                : alert.severity === 'Medium'
                ? 'border-[#F7DCA8]'
                : 'border-[#B7E8D4]';

            return (
              <article
                key={alert.id}
                className={`rounded-2xl border bg-white p-4 sm:p-5 shadow-card space-y-3 ${borderTone} ${
                  !alert.is_read ? 'ring-2 ring-[#14B8A6]/25' : ''
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <RiskBadge level={alert.severity} />
                    <span className="rounded-lg bg-[#F8FCFA] border border-[#DCEEE8] px-2.5 py-0.5 text-xs font-semibold text-[#183B36]">
                      {alert.ward_name}
                    </span>
                    {alert.is_demo_data && (
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-[#64748B]">
                        {t.common.demo}
                      </span>
                    )}
                    {!alert.is_read && (
                      <span className="rounded-full bg-[#DC5555] px-2 py-0.5 text-[10px] font-bold text-white">
                        {t.citizen.alerts.newBadge}
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-[#64748B]">
                    {new Date(alert.published_at).toLocaleString()}
                  </span>
                </div>

                <h2 className="text-base sm:text-lg font-bold text-[#183B36] flex items-start gap-2">
                  <ShieldAlert className="h-5 w-5 text-[#0F766E] shrink-0 mt-0.5" />
                  <span>{alert.title}</span>
                </h2>

                <p className="text-sm text-[#476761] leading-relaxed">{alert.description}</p>

                {alert.recommended_actions.length > 0 && (
                  <div className="rounded-xl bg-[#F8FCFA] border border-[#E2EFEA] p-3.5 space-y-1.5">
                    <div className="text-xs font-bold uppercase tracking-wider text-[#0F766E]">
                      {t.citizen.alerts.recommendedActions}
                    </div>
                    <ul className="space-y-1.5">
                      {alert.recommended_actions.map((act) => (
                        <li key={act} className="flex items-start gap-2 text-xs sm:text-sm text-[#183B36]">
                          <CheckCircle2 className="h-4 w-4 text-[#36A477] shrink-0 mt-0.5" />
                          <span>{act}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="flex justify-end">
                  {alert.is_read ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#36A477]">
                      <Check className="h-3.5 w-3.5" />
                      {t.citizen.alerts.markedAsRead}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => markAsRead(alert.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#EAF7F3] px-3.5 py-2 text-xs font-semibold text-[#0F766E] hover:bg-[#0F766E] hover:text-white transition-colors"
                    >
                      <Check className="h-3.5 w-3.5" />
                      {t.citizen.alerts.markAsRead}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {pushSmsNotice && (
        <div className="flex items-start gap-2 rounded-2xl border border-[#DCEEE8] bg-[#EAF7F3]/70 p-3.5 text-xs text-[#0F766E]">
          <Info className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{language === 'te' ? t.citizen.alerts.pushSmsNotice : pushSmsNotice}</span>
        </div>
      )}
    </div>
  );
};
