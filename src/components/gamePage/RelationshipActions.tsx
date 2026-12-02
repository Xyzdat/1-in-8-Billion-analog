import { useState } from 'react';
import { sessionsApi } from '../../api';
import type { RelationshipEffects, RelationshipInteractionOption } from '../../api/relationshipTypes';
import type { Session } from '../../api/sessionTypes';
import { formatServerMoney } from '../../game/financePresentation';
import { useSessionResource } from '../../game/useSessionResource';
import type { ServerLife } from '../../game/useServerLife';
import styles from './GameTabs.module.scss';

export type RelationshipContext = { session: Session; server: ServerLife };

const icons: Record<string, string> = {
  gift: '🎁',
  'spend-time': '☕',
  reconcile: '🤝',
  talk: '💬',
  'check-in': '📞',
  'reach-out': '✉️',
};

const effectLabels: Record<keyof RelationshipEffects, string> = {
  closeness: 'Близость',
  trust: 'Доверие',
  happiness: 'Счастье',
  relationships: 'Отношения',
  partnerSatisfaction: 'Удовлетворённость отношениями',
  partnerConflict: 'Конфликт',
};

function ActionOption({ option, disabled, onSelect }: {
  option: RelationshipInteractionOption;
  disabled: boolean;
  onSelect: () => void;
}) {
  const effects = (Object.keys(effectLabels) as (keyof RelationshipEffects)[])
    .filter((key) => option.effects[key] !== 0);

  return (
    <div className={styles.people__action}>
      <button type="button" disabled={disabled} onClick={onSelect}>
        <span aria-hidden="true">{icons[option.id] ?? '💬'}</span>
        <strong>{option.label}</strong>
        <span className={styles.people__price}>{formatServerMoney(option.cost, option.currency)}</span>
      </button>
      {option.description && <p>{option.description}</p>}
      {effects.length > 0 && (
        <div className={styles.people__effects}>
          {effects.map((key) => {
            const value = option.effects[key];
            return (
              <span key={key}>
                {effectLabels[key]} {value > 0 ? `+${value}` : `−${Math.abs(value)}`}
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function RelationshipActions({ personId, session, server }: RelationshipContext & { personId: string }) {
  const [submitted, setSubmitted] = useState(false);
  const { data, loading, error, retry } = useSessionResource(
    session,
    server,
    `relationship:${personId}`,
    (signal) => sessionsApi.getRelationshipInteractions(session.id, personId, signal),
  );
  const blocked = loading || Boolean(error) || server.busy || Boolean(server.failure?.retry)
    || data?.version !== session.version || session.state.status === 'COMPLETE' || Boolean(session.state.pendingDecision);
  const failure = submitted ? server.failure : null;

  return (
    <div className={styles.people__actions}>
      <h4>Действия</h4>

      {failure ? (
        <div className={styles.people__actionFeedback} role="alert">
          <p>{failure.message}</p>
          {failure.retry && (
            <button type="button" onClick={failure.retry} disabled={server.busy}>
              Повторить действие
            </button>
          )}
        </div>
      ) : submitted && server.notice && (
        <p className={styles.people__actionFeedback} role="status">{server.notice}</p>
      )}

      {error ? (
        <div className={styles.people__actionFeedback} role="alert">
          <p>{error}</p>
          <button type="button" onClick={retry}>Повторить загрузку</button>
        </div>
      ) : !data ? (
        <p className={styles.people__actionFeedback} role="status">Загружаем действия…</p>
      ) : data.available && data.options.length > 0 ? (
        <div className={styles.people__actionList}>
          {data.options.map((option) => (
            <ActionOption
              key={option.id}
              option={option}
              disabled={blocked}
              onSelect={() => {
                setSubmitted(true);
                server.interactWithRelative(personId, option, data.version);
              }}
            />
          ))}
        </div>
      ) : (
        <p className={styles.people__actionFeedback} role="status">
          {data.reason || 'Сейчас доступных действий нет.'}
        </p>
      )}
    </div>
  );
}
