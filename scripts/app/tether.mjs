// Loaded into the server processes: they stop when the launcher is gone, however it was ended.
process.on('disconnect', () => process.exit(0));
process.channel?.unref();
