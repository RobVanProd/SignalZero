// Runs inside the archived HTML via Playwright. Its reference repair sets up
// each verification, just as in the campaign unit test. Use this build's own
// consoles, instruments, scoring and save functions throughout the shift.
export function finishRelease(count) {
  const api = window.__SZ__, app = api.app;
  const assert = (ok, message) => {
    if (!ok) throw Error(app.mission().id + ' in archived build · ' + message);
  };
  const press = button => {
    assert(button && !button.disabled, 'missing or disabled control');
    button.click();
  };
  const button = text => press([...document.querySelectorAll('.overlay button')].find(b =>
    b.textContent.trim().toLowerCase() === text.toLowerCase()));
  const run = (host, ...lines) => {
    for (const line of lines) api.run(host, line);
  };
  const dispatch = 'DISPATCH-01', ward = 'NURSE-STATION', guest = 'GUEST-KIOSK';
  const records = 'curl https://clinic.ops.example/health', portal = 'curl https://portal.example.net/';
  const backup = 'curl https://backup.example.net/health', upload = 'curl -6 https://backup6.example.net/health';
  const echo = 'ping 10.43.10.50';
  const earlyChecks = [
    () => run('ACCESS-SW', 'enable', 'show interfaces status'),
    () => run(dispatch, 'ipconfig /all'),
    () => run(dispatch, records),
    () => run(dispatch, backup),
    () => run(guest, records, portal),
    () => run(ward, records),
    () => run('STAFF-LAPTOP', records),
    () => run('CORE-SRV', 'dhcp-lease-list'),
    () => run(dispatch, 'pathping backup.example.net'),
    () => run(guest, 'ipconfig /renew', portal),
    () => { run(dispatch, 'ipconfig'); run('CORE-SRV', upload); },
    () => run(dispatch, echo, 'ssh admin@10.43.10.50', 'nightshift', records, 'exit'),
    () => run(ward, records),
    () => run(ward, records),
    () => run(dispatch, records),
    () => run(dispatch, records),
    () => run(dispatch, backup),
    () => run('STAFF-LAPTOP', records),
    () => run('CORE-SRV', upload),
    () => { run(dispatch, records); run(ward, records); },
  ];
  const wall = action => {
    api.open('WALL');
    action();
    app.closeOverlay();
  };
  const measure = (device, command) => {
    if (command) {
      if (app.eng.s.devices[device].os === 'ios') run(device, 'enable');
      return run(device, command);
    }
    api.open(device);
    if (device === 'VOIP-PHONE') button('Test call');
    app.closeOverlay();
  };
  function verify(m, i) {
    if (earlyChecks[i]) return earlyChecks[i]();
    if (m.response) {
      wall(() => button('Test site'));
      for (const t of m.response.tests) measure(t.dev, t.line);
    } else if (m.wireless) {
      if (m.wireless.walk) for (const id of ['WALL', dispatch]) {
        api.travel(id);
        wall(() => button('Take sample here'));
      }
      run(guest, 'netsh wlan show interfaces', portal);
    } else if (m.vpn) {
      const commands = { echo, limit: 'ping -f -l 1392 10.43.10.50', over: 'ping -f -l 1393 10.43.10.50' };
      for (const key of m.vpn.tests) {
        if (commands[key]) run(dispatch, commands[key]);
        else wall(() => press(document.querySelector('[data-vpn-test="' + key + '"]')));
      }
    } else {
      for (const t of m[m.wall.key].tests) {
        if (t.test) wall(() => {
          if (t.test === 'file') document.querySelector('#op-rate').value = '800';
          press(document.querySelector('[data-pl="' + t.test + '"]'));
        });
        else measure(t.where, t.cmd);
      }
    }
  }

  for (let i = 0; i < count; i++) {
    const m = app.mission(), camp = app.campaign;
    assert(camp.st.index === i && camp.st.phase === 'main', 'unexpected briefing');
    button('Start incident');
    if (i === 0) {
      app.useHint();
      api.open(dispatch);
      app.term.submit('ipconfig /all');
      app.closeOverlay();
    }
    m.reference(app.eng);
    assert(app.evaluate('action').status === 'verify', 'reference did not reach sign-off');
    verify(m, i);
    if (m.aftershock) {
      for (let t = 0; t < 400 && camp.st.phase !== 'complete'; t++) {
        app.eng.advance(1);
        const ev = camp.tick();
        if (ev?.status === 'won') app.onMissionWon(ev);
      }
    }
    assert(camp.st.phase === 'complete' && camp.st.results.length === i + 1,
      'incomplete checks ' + JSON.stringify(camp.evidenceStatus()));
    // Skip the animation only after onMissionWon has recorded and saved the result.
    app.clearDesk();
    app.advanceCampaign();
  }
  assert(app.campaign.done, 'expected the end of the old campaign');
}
