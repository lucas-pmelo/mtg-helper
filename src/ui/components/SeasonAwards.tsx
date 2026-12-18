import type { Award, AwardTone } from '../../domain/history/awards';
import { CommanderRow } from './CommanderRow';

type SeasonAwardsProps = {
  awards: Award[];
};

const SECTIONS: { tone: AwardTone; title: string }[] = [
  { tone: 'glory', title: 'Glórias' },
  { tone: 'shame', title: 'Vergonhas' },
];

export function SeasonAwards({ awards }: SeasonAwardsProps) {
  return (
    <>
      {SECTIONS.map(({ tone, title }) => {
        const section = awards.filter((award) => award.tone === tone);
        if (section.length === 0) return null;

        return (
          <section key={tone} data-tone={tone}>
            <h2>{title}</h2>
            <div className="awards">
              {section.map((award) => (
                <AwardCard award={award} key={award.id} />
              ))}
            </div>
          </section>
        );
      })}
    </>
  );
}

function AwardCard({ award }: { award: Award }) {
  return (
    <article className="card award" data-award={award.id} data-tone={award.tone}>
      <header className="award-head">
        <h3 className="award-title">{award.title}</h3>
        <span className="award-score">{award.score}</span>
      </header>

      <div className="award-holders">
        {award.holders.map((holder) =>
          holder.commander ? (
            <CommanderRow
              key={holder.name}
              commander={holder.commander}
              subtitle={holder.subtitle}
              size={40}
            />
          ) : (
            <span className="award-holder" key={holder.name}>
              {holder.name}
            </span>
          ),
        )}
      </div>

      <p className="muted award-criterion">{award.criterion}</p>
    </article>
  );
}
