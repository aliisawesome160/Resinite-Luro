// A launcher can detach after the window opens. Only ignore a disconnected
// diagnostic stream. Transfer failures must still stop their own session.
function guardOutput(stream) {
  stream?.on('error', error => {
    if (error.code !== 'EPIPE') throw error;
  });
}
function watchBackend(session, finish) {
  session.process.stdin?.on('error', error => {
    if (session.completed || session.canceled) return;
    const closed = ['EPIPE','ERR_STREAM_DESTROYED','ERR_STREAM_WRITE_AFTER_END','ECONNRESET'].includes(error.code);
    finish(closed ? new Error(session.backendError ||
      'The '+session.kind+' process disconnected. Check the console and backup before trying again. No automatic retry.') : error, session);
  });
}
module.exports={guardOutput,watchBackend};
