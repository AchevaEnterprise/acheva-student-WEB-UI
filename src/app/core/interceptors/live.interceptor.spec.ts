import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { LiveData } from '../live-data';
import { liveInterceptor } from './live.interceptor';

describe('live interceptor', () => {
  let http: HttpClient;
  let server: HttpTestingController;
  let changed: jasmine.Spy;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([liveInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    server = TestBed.inject(HttpTestingController);
    changed = spyOn(TestBed.inject(LiveData), 'changed');
  });

  afterEach(() => server.verify());

  it('reports each kind of save, and only once it has gone through', () => {
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      changed.calls.reset();
      http.request(method, '/api/devices/1').subscribe();
      expect(changed).not.toHaveBeenCalled();
      server.expectOne('/api/devices/1').flush({});
      expect(changed).toHaveBeenCalledTimes(1);
    }
  });

  it('stays quiet for a read and for a save that was refused', () => {
    http.get('/api/devices').subscribe();
    server.expectOne('/api/devices').flush({});

    http.post('/api/devices', {}).subscribe({ error: () => undefined });
    server.expectOne('/api/devices').flush({}, { status: 409, statusText: 'Conflict' });
    expect(changed).not.toHaveBeenCalled();
  });

  it('stays quiet for writes that change nothing on screen', () => {
    for (const url of [
      '/api/auth/students/signin',
      '/api/auth/students/refresh-token',
      '/api/auth/device-code/verify',
      '/api/auth/logout',
      '/api/messaging/conversations/1/messages',
      '/api/notifications/1/read',
      '/api/identity/me',
      '/api/identity/me/review',
      '/api/transcripts/me/issue',
      '/api/alumni/me/record/issue',
      '/api/school-fees/me/checkout',
      '/api/service-charge/me/checkout',
      '/api/transactions/dues/1',
    ]) {
      http.post(url, {}).subscribe();
      server.expectOne(url).flush({});
    }
    expect(changed).not.toHaveBeenCalled();
  });

  it('reports the saves a student makes', () => {
    const saves = [
      ['PATCH', '/api/registrations/me/electives'],
      ['POST', '/api/registrations/me/extra-year'],
      ['POST', '/api/school-fees/me/receipts'],
      ['PATCH', '/api/students/me/details'],
      ['POST', '/api/devices/sign-out-others'],
    ];
    for (const [method, url] of saves) {
      http.request(method, url, { body: {} }).subscribe();
      server.expectOne(url).flush({});
    }
    expect(changed).toHaveBeenCalledTimes(saves.length);
  });
});
