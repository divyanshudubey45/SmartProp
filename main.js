import { spawn } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = dirname(fileURLToPath(import.meta.url));
const backend = spawn(process.execPath, ['server.js'], {
    cwd: resolve(projectRoot, 'backend'),
    stdio: 'inherit'
});

backend.on('error', error => {
    console.error('Unable to start the SmartProp backend.', error);
    process.exitCode = 1;
});

backend.on('exit', (code, signal) => {
    process.exitCode = code ?? (signal ? 1 : 0);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, () => {
        if (backend.exitCode === null) backend.kill(signal);
    });
}
