/*
 * The people on the list, as this world draws people. Each is dressed and
 * combed after their own portrait (public/people/): a likeness to smile at,
 * never a copy of a face. Someone new without a line here gets a passer-by's
 * looks until they have one.
 */
import type { Appearance } from '../walk/person';

export const LOOKS: Readonly<Record<string, Partial<Appearance>>> = {
  'dmitry-shevelenko': { h: 1.77, skin: '#d9a78a', hair: '#4a382e', hairStyle: 'crop', top: 'sweater', topColor: '#1d1e21', inner: '#1d1e21', bottomColor: '#3a4456', shoes: '#1b1a19', beard: true },
  'satyen-sangani': { h: 1.77, skin: '#b98058', hair: '#3a322d', hairStyle: 'bald', top: 'sweater', topColor: '#1f2f63', inner: '#b9cce6', bottomColor: '#3a3d44', shoes: '#43332a' },
  'mohit-daswani': { h: 1.77, skin: '#b47a56', hair: '#77736f', hairStyle: 'side', top: 'shirt', topColor: '#1b2238', inner: '#15161a', bottomColor: '#4b4d52', shoes: '#1b1a19' },
  'sejal-patel-daswani': { h: 1.66, skin: '#b5805f', hair: '#1a1717', hairStyle: 'long', top: 'shirt', topColor: '#dfe6f2', inner: '#dfe6f2', bottomColor: '#27304a', shoes: '#43332a' },
  'aditya-naganath': { h: 1.77, skin: '#8d5b3f', hair: '#171515', hairStyle: 'crop', top: 'blazer', topColor: '#1c2434', inner: '#8db4e6', bottomColor: '#5b5d4b', shoes: '#43332a' },
  'isaac-silverman': { h: 1.82, skin: '#d3a184', hair: '#4b3224', hairStyle: 'side', top: 'blazer', topColor: '#ddd2c0', inner: '#f1eee8', bottomColor: '#d2c7b4', shoes: '#77604a', beard: true },
  'ben-shen': { h: 1.77, skin: '#d2a07e', hair: '#171514', hairStyle: 'crop', top: 'sweater', topColor: '#5a5651', inner: '#5a5651', bottomColor: '#2f374a', shoes: '#dedbd4' },
  'nirav-chheda': { h: 1.77, skin: '#b67d5a', hair: '#1b1716', hairStyle: 'side', top: 'blazer', topColor: '#7fa9bf', inner: '#d9c4cb', bottomColor: '#2c3a52', shoes: '#77604a' },
  'grace-kim': { h: 1.66, skin: '#e3b698', hair: '#191516', hairStyle: 'long', top: 'shirt', topColor: '#3f5fd0', inner: '#3f5fd0', bottomColor: '#e2ddd2', shoes: '#dedbd4' },
  'mike-donohue': { h: 1.83, skin: '#e2b79f', hair: '#191a1d', hairStyle: 'side', top: 'blazer', topColor: '#2b5590', inner: '#f4f2ee', bottomColor: '#a89d88', shoes: '#54402f' },
  'eva-sasson': { h: 1.66, skin: '#d9aa8c', hair: '#4a3527', hairStyle: 'bun', top: 'blazer', topColor: '#d8c07a', inner: '#18181a', bottomColor: '#1f2024', shoes: '#1b1a19' },
  'angela-mcneal': { h: 1.66, skin: '#e0b394', hair: '#4b2f22', hairStyle: 'bob', top: 'sweater', topColor: '#f3f0ea', inner: '#f3f0ea', bottomColor: '#5f7694', shoes: '#dedbd4' },
  'brian-wu': { h: 1.77, skin: '#ddb093', hair: '#161515', hairStyle: 'side', top: 'blazer', topColor: '#17181b', inner: '#f4f2ee', bottomColor: '#17181b', shoes: '#121212' },
  'dan-schlosser': { h: 1.84, skin: '#cf9878', hair: '#5a3a28', hairStyle: 'crop', top: 'coat', topColor: '#20332a', inner: '#20332a', bottomColor: '#45505f', shoes: '#6a5038', beard: true },
  'harry-lee': { h: 1.77, skin: '#cf9a78', hair: '#181615', hairStyle: 'crop', top: 'shirt', topColor: '#1a1f30', inner: '#1a1f30', bottomColor: '#6f6a60', shoes: '#1b1a19' },
  'hyonjee-joo': { h: 1.66, skin: '#e6bb9f', hair: '#161314', hairStyle: 'long', topColor: '#f3f1ec', inner: '#f3f1ec', bottomColor: '#3b5478', shoes: '#dedbd4', rolled: true, stripe: true, top: 'sweater', accent: '#34445e' },
  'ian-zapolsky': { h: 1.77, skin: '#e0b299', hair: '#2a2522', hairStyle: 'side', top: 'sweater', topColor: '#12403f', inner: '#12403f', bottomColor: '#34373f', shoes: '#43332a' },
  'jillian-ross': { h: 1.66, skin: '#e6bda6', hair: '#3a251d', hairStyle: 'long', top: 'sweater', topColor: '#18181b', inner: '#18181b', bottomColor: '#4a4f5a', shoes: '#1b1a19' },
  'justin-zhao': { h: 1.77, skin: '#cf9871', hair: '#141314', hairStyle: 'side', top: 'shirt', topColor: '#cfe0f2', inner: '#cfe0f2', bottomColor: '#3a4660', shoes: '#dedbd4', rolled: true },
  'keren-baruch': { h: 1.66, skin: '#e6bca6', hair: '#4a362b', hairStyle: 'long', top: 'sweater', topColor: '#1e2c55', inner: '#1e2c55', bottomColor: '#8a8f98', shoes: '#77604a' },
  'michael-retchin': { h: 1.77, skin: '#dda788', hair: '#4a3123', hairStyle: 'side', top: 'shirt', topColor: '#efd9d2', inner: '#efd9d2', bottomColor: '#45526a', shoes: '#77604a' },
  'yoon-ji-nam': { h: 1.66, skin: '#e6b596', hair: '#1a1516', hairStyle: 'bun', top: 'shirt', topColor: '#b58a4a', inner: '#b58a4a', bottomColor: '#efe9dc', shoes: '#a89d88', glasses: true, rolled: true },
  'wayne-ting': { h: 1.77, skin: '#cf9b78', hair: '#171514', hairStyle: 'side', top: 'blazer', topColor: '#232f55', inner: '#8fb2e2', bottomColor: '#232f55', shoes: '#3a2a22' },
  'sean-duffy': { h: 1.84, skin: '#d8a283', hair: '#251e1b', hairStyle: 'crop', top: 'shirt', topColor: '#c3cbd6', inner: '#c3cbd6', bottomColor: '#2f374a', shoes: '#6a5038', beard: true },
  'jean-denis-greze': { h: 1.81, skin: '#d9a286', hair: '#8d7a68', hairStyle: 'side', top: 'sweater', topColor: '#17191d', inner: '#17191d', bottomColor: '#4c5f7c', shoes: '#dedbd4', beard: true },
  'shensi-ding': { h: 1.66, skin: '#e6bb9f', hair: '#16161a', hairStyle: 'long', top: 'shirt', topColor: '#1f5068', inner: '#1f5068', bottomColor: '#e6e1d6', shoes: '#1b1a19' },
  'gil-feig': { h: 1.77, skin: '#dba68a', hair: '#5a4232', hairStyle: 'side', top: 'sweater', topColor: '#3a4038', inner: '#3a4038', bottomColor: '#2e3a4e', shoes: '#6a5038', beard: true },
  'sam-aarons': { h: 1.77, skin: '#d6a184', hair: '#251e1b', hairStyle: 'crop', top: 'shirt', topColor: '#e4e3df', inner: '#b8bcc0', bottomColor: '#5d6a7e', shoes: '#77604a', beard: true, glasses: true },
  'shruti-van-dyke-gandhi': { h: 1.66, skin: '#9c6748', hair: '#1b1616', hairStyle: 'bun', top: 'shirt', topColor: '#25262a', inner: '#25262a', bottomColor: '#6a3a3a', shoes: '#1b1a19' },
};
