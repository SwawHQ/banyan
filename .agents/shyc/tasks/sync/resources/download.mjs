const timeoutMs = 20_000;

export async function downloadResource(source, id) {
  console.error('[shyc] Downloading resource '+id+' (this may take a while)');
  try {
    const response = await fetch(source,{
      signal:AbortSignal.timeout(timeoutMs),
      headers:{accept:'*/*','user-agent':'shycomet-external-resource-sync'}
    });
    if (!response.ok) throw new Error('HTTP ' + response.status + ' ' + response.statusText);
    return Buffer.from(await response.arrayBuffer());
  } catch (error) {
    const reason = error.name === 'TimeoutError' ? 'fetch timed out after ' + timeoutMs + 'ms' : error.message;
    throw new Error(id + ': fetch failed: ' + reason);
  }
}
