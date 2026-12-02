import { useMemo, useRef, useState } from 'react';
import type { CSSProperties, MouseEvent, ReactNode, RefObject } from 'react';
import type { CharacterSettings, CharacterStats as InitialCharacterStats } from '../../types/character';
import { character } from '../../mocks/mockData';
import { gameDefaults, statLabels } from '../../mocks/lifeEvents';
import type { GameStats } from '../../mocks/lifeEvents';
import { speeds, YEAR_MS } from '../../game/simulation';
import { useLifeSimulation } from '../../game/useLifeSimulation';
import { useServerClock } from '../../game/useServerClock';
import { useServerHistory } from '../../game/useServerHistory';
import type { ServerLife } from '../../game/useServerLife';
import type { AdultLife, BirthDetails, Session, SessionYearFocus, SimulationFamilyMember, YearFocusId } from '../../api/sessionTypes';
import { completedLifeMessage, gameFamilyFacts, gameFamilySummary, toServerDecision, toServerHistory } from '../../game/serverPresentation';
import type { PresentedLifeEvent } from '../../game/serverPresentation';
import { sessionsApi } from '../../api';
import { useSessionResource } from '../../game/useSessionResource';
import { useLifeFavorites } from '../../game/useLifeFavorites';
import { getOwnedSceneProperty } from '../../game/propertyScene';
import LifeSlideshow from '../lifeSlideshow/LifeSlideshow';
import RollingNumber from '../rollingNumber/RollingNumber';
import EventConsequences from './EventConsequences';
import EngineCredit from '../bearthSetupPage/EngineCredit';
import GameScene from './GameScene';
import relationshipIcon from '../../assets/game-relationships.png';
import YearFocus, { ServerYearFocus } from './YearFocus';
import YearProgress from './YearProgress';
import DecisionModal from './DecisionModal';
import ClosePeopleTab from './ClosePeopleTab';
import HistoryScroll from './HistoryScroll';
import FinancesTab from './FinancesTab';
import ServerFinancesTab from './ServerFinancesTab';
import type { ServerFinancesTabProps } from './ServerFinancesTab';
import styles from './GamePage.module.scss';
import { END_AGE } from '../../game/simulation';
import { closePeople, siblingNames } from '../../mocks/gameTabs';
import SpendingPanel from './SpendingPanel';
import { getShopItems } from '../../mocks/spendingCatalog';
import type { ShopSection } from '../../mocks/spendingCatalog';
import { ChevronDown, Pause, Play } from 'lucide-react';

type Props = {
  settings: CharacterSettings;
  stats: InitialCharacterStats;
  server?: ServerLife;
  onRestart: () => void;
  onCompleted?: (id: string) => void;
};

type LocalGame = ReturnType<typeof useLifeSimulation>;
type GameViewProps = {
  settings: Partial<{ [Key in keyof CharacterSettings]: string | null }> & { name: string };
  birthYear: number;
  game: Pick<LocalGame, 'age' | 'progress' | 'speed' | 'changeSpeed' | 'paused' | 'togglePause'
    | 'auto' | 'toggleAuto' | 'complete' | 'stats'> & { aura: number | null; events: PresentedLifeEvent[] };
  local?: { game: LocalGame; settings: CharacterSettings };
  serverFinances?: ServerFinancesTabProps & { activate: () => void };
  serverFamily?: SimulationFamilyMember[];
  serverBirthDetails?: BirthDetails | null;
  birthCountryCode?: string | null;
  serverAdult?: AdultLife | null;
  serverFocus?: { focus: SessionYearFocus; disabled: boolean; onChange: (id: YearFocusId) => void };
  sessionId?: string;
  completionMessage?: string;
  decisionDialog?: (sceneRef: RefObject<SVGSVGElement | null>) => ReactNode;
  requestStatus?: ReactNode;
  credit?: ReactNode;
  onRestart: () => void;
};

const tabs = ['Летопись', 'Бюджет', 'Близкие'] as const;
type Tab = typeof tabs[number];

function animateControl(event: MouseEvent<HTMLDivElement>) {
  const button = event.target instanceof Element ? event.target.closest('button') : null;
  if (!button || button.disabled || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const currentTransform = window.getComputedStyle(button).transform;
  for (const animation of button.getAnimations()) {
    if (animation.id === 'game-control-bounce') animation.cancel();
  }
  const bounce = button.animate([
    { transform: currentTransform === 'none' ? 'translateY(0)' : currentTransform },
    { transform: 'translateY(-4px)', offset: 0.4 },
    { transform: 'translateY(0)', offset: 0.75 },
    { transform: 'translateY(-1px)', offset: 0.9 },
    { transform: 'translateY(0)' },
  ], {
    duration: 380,
    easing: 'ease-in-out',
  });
  bounce.id = 'game-control-bounce';
}

function CharacterStats({ stats }: { stats: GameStats }) {
  return (
    <section className={styles.game__stats} aria-label="Характеристики">
      {(Object.keys(statLabels) as (keyof GameStats)[]).map((key, index) => (
        <div className={styles.game__stat} key={key}>
          <span>
            {key === 'relationships' ? (
              <img src={relationshipIcon} alt="" />
            ) : (
              ['❤️', '🙂', '🧠'][index]
            )}
            {' '}{statLabels[key]}
          </span>
          <RollingNumber value={stats[key]} />
          <progress max={100} value={stats[key]} aria-label={statLabels[key]} />
        </div>
      ))}
    </section>
  );
}

function LifeHistory({ events, birthText, peopleLabels, sessionId }: {
  events: PresentedLifeEvent[];
  birthText?: string;
  peopleLabels?: Record<string, string>;
  sessionId?: string;
}) {
  const { favorites, toggleFavorite } = useLifeFavorites(sessionId);

  return (
    <section className={styles.game__card}>
      <h2>Летопись жизни</h2>
      <p className={styles.game__muted}>
        Сначала новые · нажми на ☆, чтобы запомнить момент
      </p>
      <HistoryScroll label="События жизни" visibleRows={7} className={styles.game__history}>
        {[...events].reverse().map((event) => (
          <article
            key={event.id}
            className={styles.game__event}
            title={event.importance == null ? undefined : `Важность события: ${event.importance} из 100`}
          >
            <span className={styles.game__badge}>
              {event.age < 1
                ? '0 лет'
                : `${event.age} ${event.age === 1 ? 'год' : event.age < 5 ? 'года' : 'лет'}`}
            </span>
            <div>
              <h3>{event.title}</h3>
              <p>{event.id === 'birth' && birthText ? birthText : event.text}</p>
              <EventConsequences event={event} peopleLabels={peopleLabels} />
            </div>
            <button
              type="button"
              aria-label={`Запомнить: ${event.title}`}
              aria-pressed={favorites.includes(event.id)}
              onClick={() => toggleFavorite(event.id)}
            >
              {favorites.includes(event.id) ? '★' : '☆'}
            </button>
          </article>
        ))}
      </HistoryScroll>
    </section>
  );
}

function GameView({ settings, birthYear, game, local, serverFinances, serverFamily, serverBirthDetails, birthCountryCode, serverAdult, serverFocus, sessionId, completionMessage, decisionDialog, requestStatus, credit, onRestart }: GameViewProps) {
  const sceneRef = useRef<SVGSVGElement>(null);
  const decision = decisionDialog?.(sceneRef);
  const [showFamily, setShowFamily] = useState(false);
  const [tab, setTab] = useState<Tab>('Летопись');
  const [shop, setShop] = useState<{ section: ShopSection; itemId?: string } | null>(null);
  const localPurchases = local?.game.purchases;
  const serverPurchases = serverFinances?.resource.data?.purchases;
  const property = useMemo(() => getOwnedSceneProperty(localPurchases, serverPurchases), [localPurchases, serverPurchases]);
  const purchases = localPurchases ?? [];
  const lastMove = [...purchases].reverse().find((purchase) => purchase.section === 'city' || purchase.section === 'country');
  const location = lastMove
    ? getShopItems(lastMove.section, lastMove.country).find((item) => item.id === lastMove.itemId)?.location
    : undefined;
  const ownedHouse = property?.includes('house');
  const serverLocation = serverFinances?.resource.data?.location;
  const currentSettings = {
    ...settings,
    country: serverLocation?.country ?? location?.country ?? settings.country ?? '',
    city: serverLocation ? serverLocation.city ?? '' : location?.city ?? settings.city ?? '',
    housing: ownedHouse ? 'Загородный дом' : settings.housing,
  };
  const birthText = local
    ? `${settings.name}: рождение в ${[settings.city, settings.country].filter(Boolean).join(', ')} в ${birthYear} году. ${settings.family}. Достаток семьи: ${local.settings.wealth.toLowerCase()}. Язык в семье: ${local.settings.language.toLowerCase()}.`
    : undefined;
  const petNames = purchases.filter((purchase) => purchase.section === 'pets').map((purchase) => purchase.petName);
  const mockParents = local ? Object.fromEntries(closePeople
    .filter((person) => person.id === 'mother'
      ? ['Полная семья', 'Только мама', 'Две мамы'].includes(settings.family ?? '')
      : person.id === 'father' && ['Полная семья', 'Только папа', 'Два папы'].includes(settings.family ?? ''))
    .map((person) => [person.id, person.name])) : undefined;
  const familyDetails = [
    ...gameFamilyFacts(settings, serverFamily, serverBirthDetails, local ? siblingNames : undefined, mockParents),
    ...(petNames.length > 0 || settings.pets ? [{
      id: 'pets', label: 'Домашние животные', value: petNames.join(', ') || settings.pets,
    }] : []),
  ];
  const familySummary = gameFamilySummary(settings, serverFamily, serverBirthDetails, serverAdult);
  const housingLabel = currentSettings.housing?.split(/\s*·\s*(?=электричество|без электричества)/iu)[0];

  return (
    <main className={styles.game}>
      <section className={styles.game__age}>
        <h1>Возраст <strong>{game.age}</strong></h1>
        <div className={styles.game__meta}>
          <span title={settings.name}>{birthYear + game.age} · {settings.name}</span>
          <span>1 год = {60 / game.speed} сек.</span>
        </div>
        <YearProgress
          value={game.progress}
          paused={game.paused || game.complete || Boolean(decision)}
        />
      </section>

      <div className={styles.game__controls} onClick={animateControl}>
        <button
          type="button"
          onClick={game.togglePause}
          disabled={game.complete}
          aria-label={game.paused ? 'Продолжить' : 'Пауза'}
          className={styles.game__pausePlay}
        >
          {game.paused ? (
            <Play size={18} fill="currentColor" strokeWidth={1.5} aria-hidden="true" />
          ) : (
            <Pause size={18} fill="currentColor" strokeWidth={1.5} aria-hidden="true" />
          )}
        </button>
        {speeds.map((speed) => (
          <button
            type="button"
            key={speed}
            aria-pressed={game.speed === speed}
            onClick={() => game.changeSpeed(speed)}
            disabled={game.complete}
          >
            {speed}×
          </button>
        ))}
        <button
          type="button"
          aria-pressed={game.auto}
          onClick={game.toggleAuto}
          disabled={game.complete}
        >
          Авто
        </button>
      </div>

      {requestStatus}

      <section className={styles.game__family}>
        <GameScene
          key={sessionId}
          sceneRef={sceneRef}
          settings={settings}
          age={game.age}
          mockCareer={local?.game.events.filter((event) => event.career).at(-1)?.career}
          family={serverFamily}
          birth={serverBirthDetails}
          mock={Boolean(local)}
          sessionId={sessionId}
          countryCode={birthCountryCode}
          adult={serverAdult}
          property={property}
        />
        <button
          type="button"
          aria-expanded={showFamily}
          onClick={() => setShowFamily(!showFamily)}
        >
          {[currentSettings.city, currentSettings.country, housingLabel, familySummary].filter(Boolean).join(' · ')}
          <ChevronDown
            className={styles.game__familyChevron}
            size={14}
            strokeWidth={2.25}
            aria-hidden="true"
          />
        </button>
        <div
          className={styles.game__familyCollapse}
          data-open={showFamily}
          aria-hidden={!showFamily}
          inert={!showFamily}
        >
          <div className={styles.game__familyCollapseContent}>
            <div className={styles.game__familyDetails}>
              {familyDetails.length > 0 ? familyDetails.map((fact) => (
                <p key={fact.id}>
                  <strong>{fact.label}</strong>
                  {fact.label === 'Мама' || fact.label === 'Папа' ? ' ' : ': '}
                  {fact.value}
                </p>
              )) : (
                <p>Сведения о семье пока недоступны.</p>
              )}
            </div>
          </div>
        </div>
      </section>

      <CharacterStats stats={game.stats} />

      {game.aura !== null && (
      <section className={styles.game__card}>
        <h2>
          ⚖ Аура
          <span className={styles.game__auraValue}>
            {game.aura > 0 ? '+' : ''}{game.aura}
          </span>
        </h2>
        <div
          className={styles.game__aura}
          style={{ '--aura-position': `${(game.aura + 100) / 2}%` } as CSSProperties}
          role="meter"
          aria-label="Аура"
          aria-valuemin={-100}
          aria-valuemax={100}
          aria-valuenow={game.aura}
        >
          <span />
        </div>
        <div className={styles.game__meta}>
          <span>Тёмная<br />−100</span>
          <span>0</span>
          <span>Светлая<br />+100</span>
        </div>
      </section>
      )}

      {local ? (
        <YearFocus
          key={game.age}
          age={game.age}
          location={[currentSettings.city, currentSettings.country].filter(Boolean).join(', ')}
          value={local.game.focus}
          disabled={game.complete}
          onChange={local.game.chooseFocus}
          activity={local.game.finances.career}
        />
      ) : serverFocus ? (
        <ServerYearFocus
          key={sessionId}
          focus={serverFocus.focus}
          location={[currentSettings.city, currentSettings.country].filter(Boolean).join(', ')}
          disabled={game.complete || serverFocus.disabled}
          onChange={serverFocus.onChange}
        />
      ) : (
        <UnavailableSection title="Фокус этого года" />
      )}

      <nav className={styles.game__tabs} aria-label="Разделы жизни">
        {tabs.map((item) => (
          <button
            type="button"
            aria-pressed={tab === item}
            key={item}
            onClick={() => {
              setTab(item);
              if (item === 'Бюджет') {
                serverFinances?.activate();
              }
            }}
          >
            {item}
          </button>
        ))}
      </nav>

      <div hidden={tab !== 'Летопись'}>
        <LifeHistory
          key={sessionId ?? 'mock'}
          sessionId={sessionId}
          events={game.events}
          birthText={birthText}
          peopleLabels={serverFamily && Object.fromEntries(serverFamily.map((person) => [person.id, person.name]))}
        />
      </div>

      <div hidden={tab !== 'Бюджет'}>
        {local ? (
          <FinancesTab
            age={local.game.elapsed / YEAR_MS}
            finances={local.game.finances}
            purchases={purchases}
            onOpen={(section, itemId) => {
              if (local.game.blockTime(true)) setShop({ section, itemId });
            }}
          />
        ) : serverFinances && tab === 'Бюджет' ? (
          <ServerFinancesTab {...serverFinances} />
        ) : null}
      </div>

      {tab === 'Близкие' && (
        local ? (
          <ClosePeopleTab
            settings={local.settings}
            age={game.age}
            closeness={local.game.closeness}
          />
        ) : serverFamily ? (
          <ClosePeopleTab
            family={serverFamily}
            adult={serverAdult}
            interactions={serverFinances}
            balance={serverFinances?.resource.data?.currency === 'RUB'
              ? serverFinances.resource.data.summary.availableBalance
              : null}
          />
        ) : (
          <UnavailableSection title="Близкие" />
        )
      )}

      {game.complete && (
        <section className={styles.game__card} role="status">
          <p>{local ? 'Демонстрация завершена. Продолжение жизни появится позже' : completionMessage ?? 'Эта жизнь завершена.'}</p>
          <button className={styles.game__restart} type="button" onClick={onRestart}>
            {local ? `Прожить первые ${END_AGE} года снова` : 'Начать новую жизнь'}
          </button>
        </section>
      )}

      {credit && <section className={styles.game__card}>{credit}</section>}
      {decision}

      {shop && local && (
        <SpendingPanel
          key={shop.section}
          section={shop.section}
          initialItemId={shop.itemId}
          country={currentSettings.country}
          city={currentSettings.city}
          age={local.game.elapsed / YEAR_MS}
          balance={local.game.finances.savings}
          health={game.stats.health}
          appearance={local.game.appearance}
          purchases={purchases}
          onClose={() => setShop(null)}
          onBlockTime={local.game.blockTime}
          onBuy={local.game.purchase}
        />
      )}
    </main>
  );
}

function UnavailableSection({ title }: { title: string }) {
  return (
    <section className={styles.game__card}>
      <h2>{title}</h2>
      <p>Этот раздел пока недоступен для сохранённых жизней.</p>
    </section>
  );
}

function LocalSimulation({ settings, stats, onRestart }: Pick<Props, 'settings' | 'stats' | 'onRestart'>) {
  const game = useLifeSimulation({
    health: stats.health,
    intelligence: stats.intelligence,
    happiness: gameDefaults.happiness,
    relationships: gameDefaults.relationships,
  }, stats.appearance);
  const birthYear = Number(character.birthYear);

  return (
    <GameView
      settings={settings}
      birthYear={birthYear}
      game={game}
      local={{ game, settings }}
      onRestart={onRestart}
      decisionDialog={(sceneRef) => game.decision && (
        <DecisionModal
          key={game.decision.id}
          sceneRef={sceneRef}
          decision={game.decision}
          age={game.age}
          year={birthYear + game.age}
          onChoose={game.answerDecision}
          onAuto={game.toggleAuto}
          auto={game.auto}
          autoSeconds={game.autoSeconds}
          onDefer={game.deferDecision}
        />
      )}
    />
  );
}

function ServerSimulation({ session, server, onRestart, onCompleted }: {
  session: Session;
  server: ServerLife;
  onRestart: () => void;
  onCompleted?: (id: string) => void;
}) {
  const [financeEnabled, setFinanceEnabled] = useState(session.provider === 'local');
  const [shopOpen, setShopOpen] = useState(false);
  const financeResource = useSessionResource(
    session,
    server,
    'finances',
    (signal) => sessionsApi.getFinances(session.id, signal),
    financeEnabled,
  );
  const clock = useServerClock(session, server, shopOpen);
  const history = useServerHistory(session, clock.playedMs);
  const { name, birthYear, birthplace, background } = session.character;
  const { state } = session;
  const decision = state.pendingDecision;
  const failure = server.failure
    ? { ...server.failure, retry: server.failure.retry ?? server.refresh }
    : decision && server.decisionReviewRequired
      ? { message: server.notice, recoverable: true }
      : null;

  return (
    <>
      <GameView
        settings={{
          ...background,
          name,
          gender: session.character.gender,
          country: birthplace.country,
          city: birthplace.city,
        }}
        birthYear={birthYear}
        game={{
          ...clock,
          stats: {
            health: state.stats.health,
            happiness: state.stats.happiness,
            intelligence: state.stats.intelligence,
            relationships: state.stats.relationships,
          },
          aura: state.stats.aura,
          events: toServerHistory(history, session.highlights),
        }}
        serverFamily={session.simulation?.family}
        serverBirthDetails={session.character.birthDetails}
        birthCountryCode={birthplace.countryCode}
        serverAdult={session.simulation?.adult}
        serverFocus={session.simulation?.yearlyFocus ? {
          focus: session.simulation.yearlyFocus,
          disabled: server.busy || Boolean(server.failure?.retry),
          onChange: server.changeFocus,
        } : undefined}
        sessionId={session.id}
        completionMessage={completedLifeMessage(session.simulation?.death)}
        onRestart={onRestart}
        serverFinances={{
          session,
          server,
          resource: financeResource,
          activate: () => setFinanceEnabled(true),
          onBlockTime: setShopOpen,
        }}
        credit={session.provider === '1in8b' && <EngineCredit />}
        requestStatus={!decision && (
          <RequestStatus busy={false} failure={failure} notice={server.notice} />
        )}
        decisionDialog={(sceneRef) => decision && !clock.complete && (
          <DecisionModal
            key={decision.id}
            sceneRef={sceneRef}
            decision={toServerDecision(decision, state.history)}
            peopleLabels={Object.fromEntries((session.simulation?.family ?? []).map((person) => [person.id, person.name]))}
            age={state.age}
            year={birthYear + state.age}
            onChoose={(index) => {
              clock.cancelAutoDecision();
              server.answer(decision.options[index].id);
            }}
            onAuto={clock.toggleAuto}
            auto={clock.auto}
            autoSeconds={clock.autoSeconds}
            busy={server.busy}
            failure={failure}
          />
        )}
      />
      {state.status === 'COMPLETE' && onCompleted && (
        <LifeSlideshow
          key={session.id}
          session={session}
          finances={financeResource.data}
          automatic
          onFinish={() => onCompleted(session.id)}
        />
      )}
    </>
  );
}

function RequestStatus({ busy, failure, notice }: Pick<ServerLife, 'busy' | 'failure' | 'notice'>) {
  if (!busy && !failure && !notice) {
    return null;
  }
  return (
    <section className={styles.game__card}>
      {busy && <p role="status">Загрузка…</p>}
      {notice && <p role="status">{notice}</p>}
      {failure && <p role="alert">{failure.message}</p>}
      {failure?.retry && (
        <button type="button" className={styles.game__restart} onClick={failure.retry}>
          Повторить
        </button>
      )}
    </section>
  );
}

export default function GamePage(props: Props) {
  const [run, setRun] = useState(0);
  const { server } = props;

  if (server) {
    return server.session ? (
      <ServerSimulation
        key={server.session.id}
        session={server.session}
        server={server}
        onRestart={props.onRestart}
        onCompleted={props.onCompleted}
      />
    ) : (
      <main className={styles.game}>
        <RequestStatus busy={server.busy} failure={server.failure} notice={server.notice} />
      </main>
    );
  }

  return (
    <LocalSimulation
      key={run}
      settings={props.settings}
      stats={props.stats}
      onRestart={() => setRun((value) => value + 1)}
    />
  );
}
