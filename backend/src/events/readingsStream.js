const clients = new Set();

const sendSseEvent = (res, event, data) => {
  res.write(`event: ${event}\n`);
  res.write(`data: ${JSON.stringify(data)}\n\n`);
};

exports.attachReadingsStream = (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  sendSseEvent(res, 'connected', { ok: true });
  clients.add(res);

  // Keep the stream alive behind proxies/load balancers.
  const keepAliveTimer = setInterval(() => {
    sendSseEvent(res, 'ping', { ts: Date.now() });
  }, 25000);

  req.on('close', () => {
    clearInterval(keepAliveTimer);
    clients.delete(res);
  });
};

exports.broadcastReadingCreated = (reading) => {
  for (const client of clients) {
    sendSseEvent(client, 'reading-created', reading);
  }
};
