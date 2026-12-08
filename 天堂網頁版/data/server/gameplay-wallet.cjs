'use strict';

// Use from the server that owns combat and item state, outside HTTP handlers for player reports.
function createGameplayWallet({supabaseUrl, serviceRoleKey, fetch: transport = globalThis.fetch}) {
 const endpoint = new URL('/rest/v1/rpc/', supabaseUrl);
 if (endpoint.protocol !== 'https:' || !serviceRoleKey) {
  throw new Error('Gameplay wallet requires an HTTPS Supabase URL and server credentials.');
 }

 async function rpc(name, body) {
  const response = await transport(new URL(name, endpoint), {
   method: 'POST',
   redirect: 'error',
   headers: {
    apikey: serviceRoleKey,
    Authorization: 'Bearer ' + serviceRoleKey,
    'Content-Type': 'application/json'
   },
   body: JSON.stringify(body),
   signal: AbortSignal.timeout(10000)
  });
  const result = await response.json();
  if (!response.ok) {
   const reason = /^TM_[A-Z_]+$/.test(result?.message) ? ' ' + result.message : '';
   throw new Error('Gameplay wallet RPC failed (' + response.status + ')' + reason);
  }
  return result;
 }

 function assignDailyGoals({userId, characterId, goals}) {
  return rpc('tm_assign_daily_gameplay_goals', {
   p_user_id: userId, p_character_id: characterId, p_goals: goals
  });
 }

 function recordEvent({userId, characterId, eventId, type, facts = {}}) {
  // The authoritative event ID must survive retries. Never generate one on delivery.
  if (!eventId) throw new Error('A server-owned gameplay event ID is required.');
  return rpc('tm_record_gameplay_wallet_event', {
   p_user_id: userId, p_character_id: characterId,
   p_event_id: eventId, p_type: type, p_facts: facts
  });
 }

 return {assignDailyGoals, recordEvent};
}

module.exports = {createGameplayWallet};
