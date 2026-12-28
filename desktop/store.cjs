const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');

async function atomicWrite(file, content) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = file + '.' + crypto.randomUUID() + '.tmp';
  const handle = await fs.open(tmp, 'wx', 0o600);
  try { await handle.writeFile(content); await handle.sync(); }
  finally { await handle.close(); }
  try { await fs.rename(tmp, file); }
  catch (error) { await fs.rm(tmp, { force: true }); throw error; }
}

class DesktopStore {
  constructor(directory, schema) {
    this.directory = directory;
    this.schema = schema;
    this.file = path.join(directory, 'workspace.json');
    this.previous = path.join(directory, 'workspace.previous.json');
    this.backups = path.join(directory, 'backups');
    this.queue = Promise.resolve();
    this.lastBackup = 0;
    this.writable = false;
  }
  async backupFiles() {
    await fs.mkdir(this.backups, { recursive: true });
    return (await fs.readdir(this.backups)).filter(n => /^workspace-[0-9T-]+-[a-f0-9-]+\.json$/.test(n)).sort().reverse();
  }
  async parse(file) {
    const stat = await fs.stat(file);
    if (stat.size > 150000000) throw Error('Workspace is too large');
    return this.schema.parse(JSON.parse(await fs.readFile(file, 'utf8')));
  }
  async read() {
    await fs.mkdir(this.directory, { recursive: true });
    try { const data = await this.parse(this.file); this.writable = true; return { data, recovered: false }; }
    catch (error) {
      const missing = error.code === 'ENOENT';
      const backups = await this.backupFiles();
      for (const candidate of [this.previous, ...backups.map(n => path.join(this.backups, n))]) {
        try {
          const data = await this.parse(candidate);
          if (!missing) await fs.copyFile(this.file, path.join(this.directory, `workspace.corrupt-${Date.now()}.json`));
          await atomicWrite(this.file, JSON.stringify(data));
          this.writable = true;
          return { data, recovered: true };
        } catch (recoveryError) {
          if (!['ENOENT', undefined].includes(recoveryError.code)) throw recoveryError;
        }
      }
      if (missing && !backups.length) {
        // A missing primary with a damaged previous file is not a fresh install.
        try { await fs.stat(this.previous); } catch (e) { if(e.code === 'ENOENT') { this.writable = true; return { data: null, recovered: false }; } throw e; }
      }
      throw Error('作品数据损坏且无法自动恢复。原文件未覆盖，请从备份恢复。');
    }
  }
  enqueue(task) {
    const next = this.queue.then(task);
    this.queue = next.catch(() => {});
    return next;
  }
  async snapshot(raw) {
    const name = `workspace-${new Date().toISOString().replace(/[:.Z]/g, '-')}-${crypto.randomUUID()}.json`;
    await atomicWrite(path.join(this.backups, name), raw);
    this.lastBackup = Date.now();
    for (const old of (await this.backupFiles()).slice(20)) await fs.rm(path.join(this.backups, old));
  }
  write(value) {
    const data = this.schema.parse(value), raw = JSON.stringify(data);
    if (Buffer.byteLength(raw) > 150000000) return Promise.reject(Error('作品库超过 150 MB，请分开备份'));
    return this.enqueue(async () => {
      if (!this.writable) throw Error('作品库尚未安全读取，已阻止覆盖');
      let old;
      try { old = JSON.stringify(await this.parse(this.file)); } catch (e) { if(e.code !== 'ENOENT') throw e; }
      if (old === raw) return;
      if (old) await atomicWrite(this.previous, old);
      await atomicWrite(this.file, raw);
      if (Date.now() - this.lastBackup >= 15 * 60 * 1000) await this.snapshot(old || raw);
    });
  }
  backupNow() {
    return this.enqueue(async () => { await this.snapshot(JSON.stringify(await this.parse(this.file))); });
  }
  async prepareRestore() {
    if (this.writable) return;
    for (const file of [this.file, this.previous]) {
      try { await fs.rename(file, file + '.corrupt-' + Date.now()); }
      catch (e) { if (e.code !== 'ENOENT') throw e; }
    }
    this.writable = true;
  }
  flush() { return this.queue; }
}
module.exports = { DesktopStore, atomicWrite };
