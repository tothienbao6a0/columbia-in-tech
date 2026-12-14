import type { Metadata } from 'next';
import lowSteps from '../../../public/art/low-steps.webp';
import Accented from '@/components/Accented';
import Plate from '@/components/Plate';
import { Doc, Items, Note, Row, Say, Title } from '@/components/Doc';
import JoinForm from '@/components/membership/JoinForm';
import { art, membership, pages, signup, site } from '@/data/site';
import { listPhrase } from '@/lib/home-copy';
import { mailto } from '@/lib/initiatives';
import { maxClassYear } from '@/lib/signup';

export const metadata: Metadata = {
  title: 'Membership',
  description:
    'Who is eligible for Columbia in Tech and what membership includes. No application: if you are eligible, you are in.',
};

const copy = pages.membership;

export default function MembershipPage() {
  return (
    <Doc>
      <Title
        label={copy.label}
        title={<Accented text={copy.title} accent={copy.accent} />}
        lede={<Note>{membership.note}</Note>}
      />

      <Plate src={lowSteps} alt={art.lowSteps} lead className="-mt-10 sm:-mt-24" />

      <Row label={copy.whoLabel}>
        <Say>
          {copy.whoLead} {listPhrase(membership.eligible.map((e) => e.school))}.
        </Say>
        <Note>
          {copy.gradPrompt}{' '}
          <a href={mailto(site.email, 'Graduate alumni membership')} className="link-line text-heading">
            {copy.gradLink}
          </a>
          .
        </Note>
      </Row>

      <Row label={copy.getLabel}>
        <Items items={membership.includes.map((i) => ({ key: i.title, title: i.title, body: i.body }))} />
      </Row>

      <Row label={copy.joinLabel} id="join">
        <JoinForm
          action={signup.action}
          email={site.email}
          schools={signup.schools}
          cities={signup.cities}
          initialMaxYear={maxClassYear()}
        />
      </Row>

      <Row label={copy.helpLabel}>
        <Note>
          {copy.helpPrompt}{' '}
          <a href={mailto(site.email, 'Volunteer')} className="link-line text-heading">
            {copy.volunteer}
          </a>
          {' or '}
          <a href={mailto(site.email, 'Partnerships & press')} className="link-line text-heading">
            {copy.partner}
          </a>
          .
        </Note>
      </Row>
    </Doc>
  );
}
