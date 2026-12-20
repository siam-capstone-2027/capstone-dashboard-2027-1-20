// Small dashboard client example. Load one patient at a time; never load the
// compressed 200,000-patient database in the browser.
export function createPatientApi(baseUrl, token) {
  const headers = { Authorization: `Bearer ${token}` };
  async function get(path) {
    const response = await fetch(`${baseUrl}${path}`, { headers });
    if (!response.ok) throw new Error(`Patient API ${response.status}`);
    return response.json();
  }
  return {
    summary: () => get('/api/summary'),
    patient: (id) => get(`/api/patients/${encodeURIComponent(id)}`),
    patients: (limit = 25, offset = 0) => get(`/api/patients?limit=${limit}&offset=${offset}`),
    medications: (id) => get(`/api/patients/${encodeURIComponent(id)}/medications`),
    doctors: (limit = 25, offset = 0) => get(`/api/doctors?limit=${limit}&offset=${offset}`),
    telemetrySocket: (id) => new WebSocket(
      `${baseUrl.replace(/^http/, 'ws')}/ws/telemetry?patient_id=${encodeURIComponent(id)}&token=${encodeURIComponent(token)}`
    ),
  };
}
