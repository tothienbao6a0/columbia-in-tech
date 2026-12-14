import type { Metadata } from 'next';
import Accented from '@/components/Accented';
import Cta from '@/components/Cta';
import { Doc, Items, More, Note, People, Row, Say, Title } from '@/components/Doc';
import {
  council,
  eventFormats,
  fellowship,
  grants,
  otherInitiatives,
  pages,
  pastEvents,
  pastSpeakers,
  site,
} from '@/data/site';
import { listPhrase } from '@/lib/home-copy';
import { formatEventDate, mailto, sortEventsNewestFirst } from '@/lib/initiatives';

export const metadata: Metadata = {
  title: 'Initiatives',
  description: 'The Hsing Fellowship, CIT Grants, the Distinguished Alumni Council, and events.',
};

const copy = pages.initiatives;
const { cohort0 } = fellowship;
const cohortNumbers = [cohort0.fellows, cohort0.speakers, cohort0.dinners];
const events = sortEventsNewestFirst(pastEvents);

export default function InitiativesPage() {
  return (
    <Doc>
      <Title label={copy.label} title={<Accented text={copy.title} accent={copy.accent} />} />

      <Row label={copy.fellowship.label} id="fellowship">
        <Say>{fellowship.summary}</Say>
        <div className="mt-14 sm:mt-16">
          <p className="label">{copy.fellowship.cohort(cohort0.years)}</p>
          <dl className="mt-5 grid grid-cols-3 gap-6">
            {copy.fellowship.numbers.map((label, i) => (
              <div key={label} className="flex flex-col">
                <dt className="order-last mt-2 text-[0.95rem] text-muted-foreground">{label}</dt>
                <dd className="display t-2 tabular-nums">{cohortNumbers[i]}</dd>
              </div>
            ))}
          </dl>
        </div>
        <Note className="mt-14 sm:mt-16">{fellowship.eligibility}</Note>
        <Cta href={fellowship.interestForm} arrow="out" className="mt-8">
          {copy.fellowship.cta}
        </Cta>
      </Row>

      {fellowship.mentors.length > 0 && (
        <Row label={copy.fellowship.mentorsLabel}>
          <People people={fellowship.mentors} showClass={false} />
          <Note className="mt-12">
            {copy.fellowship.inMemory}{' '}
            <a
              href={fellowship.namesake.href}
              target="_blank"
              rel="noopener noreferrer"
              className="link-line font-medium text-heading"
            >
              {fellowship.namesake.name}
            </a>
            , {fellowship.namesake.cls}.
          </Note>
        </Row>
      )}

      <Row label={copy.grants.label} id="grants">
        <Say>{grants.summary}</Say>
        <Note className="mt-8">{listPhrase(grants.areas)}.</Note>
        <p className="mt-8">
          <More href={mailto(site.email, copy.grants.subject)}>{copy.grants.cta}</More>
        </p>
      </Row>

      {council.members.length > 0 && (
        <Row label={copy.council.label} id="council">
          <Say>{council.summary}</Say>
          <People people={council.members} className="mt-14 sm:mt-16" />
        </Row>
      )}

      {eventFormats.length > 0 && (
        <Row label={copy.events.label} id="events">
          <Items
            items={eventFormats.map((e) => ({
              key: e.name,
              title: (
                <>
                  {e.name} <span className="ml-1.5 font-normal text-accent-ink">{e.meta}</span>
                </>
              ),
              body: e.body,
            }))}
          />
        </Row>
      )}

      {otherInitiatives.length > 0 && (
        <Row label={copy.other.label}>
          <Items items={otherInitiatives.map((i) => ({ key: i.name, title: i.name, body: i.body }))} />
        </Row>
      )}

      {(events.length > 0 || pastSpeakers.length > 0) && (
        <Row label={copy.archive.label} id="archive">
          {events.length > 0 ? (
            <Items
              items={events.map((e, i) => ({
                key: `${e.name}-${i}`,
                title: e.name,
                body: `${formatEventDate(e.date)} · ${e.city}`,
              }))}
            />
          ) : (
            <People people={pastSpeakers} />
          )}
        </Row>
      )}
    </Doc>
  );
}
