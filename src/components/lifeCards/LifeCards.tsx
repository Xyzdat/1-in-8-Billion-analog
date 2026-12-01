import type { SessionSummary } from '../../api/sessionTypes';
import { ageText, completedLifePrefix, lifeYears } from '../../game/completedLives';
import type { CompletedLifeEntry } from '../../game/completedLives';
import { lives as parallelLives } from '../../mocks/mockData';
import completedImage from '../../assets/completed-life-neutral.jpg';
import morningDesk from '../../assets/completed-life-covers/morning-desk.jpg';
import gardenBench from '../../assets/completed-life-covers/garden-bench.jpg';
import rainyWindow from '../../assets/completed-life-covers/rainy-window.jpg';
import lakeEvening from '../../assets/completed-life-covers/lake-evening.jpg';
import keepsakeBox from '../../assets/completed-life-covers/keepsake-box.jpg';
import styles from './LifeCards.module.scss';

type Card = {
  id: string;
  name: string;
  years: string;
  country: string;
  description: string;
  image?: string;
};

const covers = [completedImage, morningDesk, gardenBench, rainyWindow, lakeEvening, keepsakeBox];

function coverForLife(id: string) {
  // The saved ID keeps the cover stable across reloads and when the list is reordered.
  let hash = 2166136261;
  for (const character of id) {
    hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
  }
  return covers[(hash >>> 0) % covers.length];
}

function cardFromSave({ summary, session }: CompletedLifeEntry): Card {
  return {
    id: summary.id,
    name: session?.character.name ?? summary.name,
    years: session ? lifeYears(session) : ageText(summary.age),
    country: session?.character.birthplace.country ?? '',
    description: `Прожито ${ageText(session?.state.age ?? summary.age)}.`,
    image: coverForLife(summary.id),
  };
}

function CardContent({ life }: { life: Card }) {
  return (
    <>
      {life.image && (
        <img
          className={styles.lifeCards__image}
          src={life.image}
          alt=""
          width={150}
          height={72}
          loading="lazy"
          decoding="async"
        />
      )}
      <h4 className={styles.lifeCards__name}>{life.name}</h4>
      <span className={styles.lifeCards__years}>
        {life.years} &nbsp;{life.country}
      </span>
      <p className={styles.lifeCards__description}>{life.description}</p>
    </>
  );
}

type Props = {
  entries?: CompletedLifeEntry[];
  onOpen?: (id: SessionSummary['id']) => void;
  className?: string;
};

export default function LifeCards({ entries, onOpen, className = '' }: Props) {
  const personal = entries !== undefined && entries.length > 0;
  const cards: Card[] = personal
    ? entries.map(cardFromSave)
    : parallelLives.map(({ id, name, years, country, description }) => ({
      id: String(id),
      name,
      years,
      country,
      description,
    }));

  return (
    <section
      className={`${styles.lifeCards} ${className}`}
      aria-label={personal ? 'Прожитые жизни' : 'Параллельные жизни'}
    >
      <h3 className={styles.lifeCards__title}>
        {personal ? 'Прожитые жизни' : 'Параллельные жизни'}
      </h3>
      <div className={styles.lifeCards__list}>
        {cards.map((life) => personal ? (
          <a
            key={life.id}
            className={styles.lifeCards__card}
            href={`${completedLifePrefix}${life.id}`}
            onClick={onOpen ? (event) => {
              if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
              event.preventDefault();
              onOpen(life.id);
            } : undefined}
          >
            <CardContent life={life} />
          </a>
        ) : (
          <article className={styles.lifeCards__card} key={life.id}>
            <CardContent life={life} />
          </article>
        ))}
      </div>
    </section>
  );
}
