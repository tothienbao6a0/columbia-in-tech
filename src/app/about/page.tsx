import type { Metadata } from 'next';
import cathedral from '../../../public/art/cathedral.webp';
import Accented from '@/components/Accented';
import Plate from '@/components/Plate';
import { Doc, Lit, More, Note, People, Row, Say, Title } from '@/components/Doc';
import { about, art, pages, site, stories } from '@/data/site';
import { listPhrase } from '@/lib/home-copy';
import { mailto } from '@/lib/initiatives';

const copy = pages.about;

export const metadata: Metadata = {
  title: 'About',
  description: `${about.mission.headline} ${about.mission.body[1] ?? ''}`.trim(),
};

/**
 * About is an essay, not a set of sections: the headline, three short
 * paragraphs, then who runs it, who it runs with, and where.
 */
export default function AboutPage() {
  return (
    <Doc>
      <Title
        label={copy.label}
        title={<Accented text={about.mission.headline} accent={copy.accent} />}
        lede={
          <div>
            {about.mission.body.slice(1).map((p) => (
              <Say key={p}>
                <Lit>{p}</Lit>
              </Say>
            ))}
            <Say>
              <Lit>{about.origin}</Lit>
            </Say>
            <Note>
              <Lit>{about.vision}</Lit>
            </Note>
          </div>
        }
      />

      <Plate src={cathedral} alt={art.cathedral} lead className="-mt-10 sm:-mt-24" />

      {about.team.length > 0 && (
        <Row label={copy.teamLabel}>
          <People people={about.team} />
        </Row>
      )}

      {about.partners.length > 0 && (
        <Row label={copy.partnersLabel}>
          <Say>{listPhrase(about.partners.map((p) => p.name))}.</Say>
          <p className="mt-12">
            <More href={mailto(site.email, 'Partnering with Columbia in Tech')}>{copy.partnersCta}</More>
          </p>
        </Row>
      )}

      <Row label={copy.whereLabel}>
        <Say>{about.geography.headline}</Say>
        <Note>{about.geography.body}</Note>
      </Row>

      {stories.length > 0 && (
        <Row label={copy.storiesLabel}>
          <div className="flex flex-col gap-14">
            {stories.map((s) => (
              <figure key={s.name}>
                <blockquote className="copy text-heading">
                  <p>{s.quote}</p>
                </blockquote>
                <figcaption className="copy text-muted-foreground">
                  {s.name}, {s.role} · {s.cls}
                </figcaption>
              </figure>
            ))}
          </div>
        </Row>
      )}

    </Doc>
  );
}
