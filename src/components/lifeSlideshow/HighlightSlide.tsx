import type { HighlightSlide as Slide, Session } from '../../api/sessionTypes';
import { ageText } from '../../game/completedLives';
import { lifeSlideBackdrop, lifeSlideSummary } from '../../game/lifeFilm';
import FamilyScene from '../gamePage/FamilyScene';
import styles from './LifeSlideshow.module.scss';

export default function HighlightSlide({ slide, session }: { slide: Slide; session: Session }) {
  const { character } = session;
  const backdrop = lifeSlideBackdrop(slide, session);

  return (
    <article className={styles.lifeFilm__slide} aria-labelledby="highlight-slide-title">
      <div className={styles.lifeFilm__illustration}>
        <FamilyScene
          settings={{
            name: character.name,
            gender: character.gender,
            country: character.birthplace.country,
            family: character.background?.family,
            siblings: character.background?.siblings,
          }}
          age={slide.age}
          backdrop={backdrop}
          birth={character.birthDetails}
          countryCode={character.birthplace.countryCode}
          sessionId={session.id}
        />
      </div>
      <p className={styles.lifeFilm__age}>{ageText(slide.age)}</p>
      <div className={styles.lifeFilm__story} tabIndex={0} aria-label="История важного момента">
        <h1 id="highlight-slide-title" className={styles.lifeFilm__reveal}>
          {slide.title}
        </h1>
        <p className={`${styles.lifeFilm__reveal} ${styles.lifeFilm__summary}`}>
          {lifeSlideSummary(slide)}
        </p>
      </div>
    </article>
  );
}
