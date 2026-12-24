import type { Metadata } from 'next';
import Accented from '@/components/Accented';
import { Doc, Items, Note, Row, Say, Title } from '@/components/Doc';
import JoinForm from '@/components/membership/JoinForm';
import { membership, pages, signup, site } from '@/data/site';
import { listPhrase } from '@/lib/home-copy';
import { mailto } from '@/lib/initiatives';

const copy = pages.membership;

export const metadata: Metadata = {
  title: 'Membership',
  description: copy.description,
};

export default function MembershipPage() {
  return (
    <Doc>
      <Title
        label={copy.label}
        title={<Accented text={copy.title} accent={copy.accent} />}
      />

      <Row label={copy.getLabel}>
        <Items items={membership.includes.map((i) => ({ key: i.title, title: i.title, body: i.body }))} />
      </Row>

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

      <Row label={copy.joinLabel} id="join">
        <JoinForm
          action={signup.action}
          email={site.email}
          schools={signup.schools}
          cities={signup.cities}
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
