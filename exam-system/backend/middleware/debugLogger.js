const safeStringify = (value, maxLength = 300) => {
  try {
    const serialized = JSON.stringify(value);
    return serialized.length > maxLength ? `${serialized.slice(0, maxLength)}...` : serialized;
  } catch (err) {
    return '[unserializable]';
  }
};

const debugLogger = (req, res, next) => {
  const start = Date.now();
  const requestSummary = {
    method: req.method,
    url: req.originalUrl,
    query: req.query,
    body: req.body,
    user: req.user ? req.user._id : null,
  };
  console.log('[DEBUG] request start:', safeStringify(requestSummary));

  const originalJson = res.json.bind(res);
  res.json = (data) => {
    const responseSummary = {
      status: res.statusCode,
      body: data,
    };
    console.log('[DEBUG] response send:', safeStringify(responseSummary));
    return originalJson(data);
  };

  res.on('finish', () => {
    console.log(
      `[DEBUG] request finished: ${req.method} ${req.originalUrl} status=${res.statusCode} duration=${Date.now() - start}ms`
    );
  });

  next();
};

module.exports = debugLogger;
