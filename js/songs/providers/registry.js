import { searchHinamizawa } from './hinamizawa.js';
import { searchJamendo } from './jamendo.js';
import { searchArchive } from './archive.js';
import { searchOpenverse } from './openverse.js';

export const providers = [
  {
    id: 'hinamizawa',
    name: 'Hinamizawa',
    search: searchHinamizawa
  },
  {
    id: 'jamendo',
    name: 'Jamendo',
    search: searchJamendo
  },
  {
    id: 'archive',
    name: 'Internet Archive',
    search: searchArchive
  },
  {
    id: 'openverse',
    name: 'Openverse',
    search: searchOpenverse
  }
];
