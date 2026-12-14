import { describe, expect, it } from 'vitest';
import { locationToPath, pathToLocation } from './navigation';

describe('pathToLocation', () => {
  it('parses a plain view segment', () => {
    expect(pathToLocation('#/dashboard')).toEqual({ view: 'dashboard' });
  });

  it('parses a view with an id', () => {
    expect(pathToLocation('#/project-detail/proj-1')).toEqual({ view: 'project-detail', id: 'proj-1' });
  });

  it('decodes url-encoded ids', () => {
    expect(pathToLocation('#/project-detail/a%2Fb')).toEqual({ view: 'project-detail', id: 'a/b' });
  });

  it('parses mode from the query part', () => {
    expect(pathToLocation('#/calendar?mode=production')).toEqual({ view: 'calendar', mode: 'production' });
  });

  it('parses page only when it is an integer greater than 1', () => {
    expect(pathToLocation('#/companies?page=3')).toEqual({ view: 'companies', page: 3 });
    expect(pathToLocation('#/companies?page=1')).toEqual({ view: 'companies' });
    expect(pathToLocation('#/companies?page=abc')).toEqual({ view: 'companies' });
  });

  it('parses mode and page together with an id', () => {
    expect(pathToLocation('#/calendar/proj-1?mode=absences&page=2')).toEqual({
      view: 'calendar',
      id: 'proj-1',
      mode: 'absences',
      page: 2,
    });
  });

  it('returns null for empty, root and unknown segments', () => {
    expect(pathToLocation('')).toBeNull();
    expect(pathToLocation('#')).toBeNull();
    expect(pathToLocation('#/')).toBeNull();
    expect(pathToLocation('#/nope')).toBeNull();
    expect(pathToLocation('#/nope/1')).toBeNull();
  });
});

describe('locationToPath', () => {
  it('builds a plain hash', () => {
    expect(locationToPath('dashboard')).toBe('#/dashboard');
  });

  it('appends an encoded id', () => {
    expect(locationToPath('project-detail', 'a/b')).toBe('#/project-detail/a%2Fb');
  });

  it('appends mode and page query params', () => {
    expect(locationToPath('calendar', undefined, undefined, 'production')).toBe('#/calendar?mode=production');
    expect(locationToPath('companies', 'c-1', 2)).toBe('#/companies/c-1?page=2');
  });

  it('round-trips through pathToLocation', () => {
    const path = locationToPath('project-detail', 'a/b', 3, 'grid');
    expect(pathToLocation(path)).toEqual({ view: 'project-detail', id: 'a/b', page: 3, mode: 'grid' });
  });
});
