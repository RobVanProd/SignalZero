// Work through the first guided repair using only the visible patch panel and meter controls.
export async function firstOrder(field) {
  const press = (key, value = '') => field.locator(`button[data-do="${key}"][data-v="${value}"]:visible`).first().click();
  for (const k of [0, 1, 2]) {
    await press('measure', k);
    await press(k === 2 ? 'control' : 'problem', k);
  }
  await press('prepare');
  await press('cord', 0);
  await press('socket', '01');
  await press('cord', 1);
  await press('socket', '02');
  await press('deploy');
  for (const k of [0, 1, 2]) await press('measure', k);
  await press('sign');
  // The label printer is still online while the visitor loses its port.
  await press('judge', 1);
  await press('judge', 2);
  await press('submit');
  await field.getByText('Both predictions held', { exact: false }).first().waitFor();
}
