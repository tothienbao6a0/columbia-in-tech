import type { Metadata } from 'next';
import Archive from '@/components/initiatives/Archive';
import Council from '@/components/initiatives/Council';
import Events from '@/components/initiatives/Events';
import Fellowship from '@/components/initiatives/Fellowship';
import Grants from '@/components/initiatives/Grants';
import Hero from '@/components/initiatives/Hero';

export const metadata: Metadata = {
  title: 'Initiatives',
  description: 'The Hsing Fellowship, CIT Grants, the Distinguished Alumni Council, and events.',
};

const index = [
  { id: 'fellowship', label: 'Fellowship' },
  { id: 'grants', label: 'Grants' },
  { id: 'council', label: 'Council' },
  { id: 'events', label: 'Events' },
  { id: 'archive', label: 'Archive' },
];

export default function InitiativesPage() {
  return (
    <>
      <Hero items={index} />
      <Fellowship />
      <Grants />
      <Council />
      <Events />
      <Archive />
    </>
  );
}
