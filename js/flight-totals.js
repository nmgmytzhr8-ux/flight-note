const FlightTotals = (() => {
  function isActual(record) {
    if (record.participation) return record.participation==='본인 실제 비행';
    return ['LCL','TG','CCX'].includes(record.type);
  }

  function hours(flights) {
    const parts = flights.map(flight => String(flight.duration ?? '').trim())
      .map(value => /e/i.test(value) ? String(Number(value)) : value)
      .filter(value => /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(value))
      .map(value => value.split('.'));
    if (!parts.length) return '';
    const places = parts.reduce((max,[,fraction]) => Math.max(max,fraction?.length ?? 0),1);
    const total = parts.reduce((sum,[whole,fraction='']) => sum + BigInt(whole+fraction.padEnd(places,'0')),0n);
    const digits = String(total).padStart(places+1,'0');
    return digits.slice(0,-places) + '.' + (digits.slice(-places).replace(/0+$/,'') || '0');
  }

  function landings(flights) {
    const values = flights.map(flight => String(flight.landings ?? '').trim()).filter(value => /^\d+$/.test(value));
    return values.length ? String(values.reduce((sum,value) => sum+BigInt(value),0n)) : '';
  }

  return {isActual,hours,landings};
})();
