// Helper script to kill process on port 3000
const { exec } = require('child_process');
const PORT = process.env.PORT || 3000;

console.log(`Looking for process on port ${PORT}...`);

exec(`netstat -ano | findstr :${PORT}`, (error, stdout, stderr) => {
    if (error || !stdout) {
        console.log(`No process found on port ${PORT}`);
        return;
    }

    const lines = stdout.trim().split('\n');
    const pids = new Set();
    
    lines.forEach(line => {
        const match = line.match(/\s+(\d+)$/);
        if (match) {
            pids.add(match[1]);
        }
    });

    if (pids.size === 0) {
        console.log(`No process found on port ${PORT}`);
        return;
    }

    console.log(`Found ${pids.size} process(es) on port ${PORT}:`);
    pids.forEach(pid => console.log(`  PID: ${pid}`));

    pids.forEach(pid => {
        exec(`taskkill /PID ${pid} /F`, (error, stdout, stderr) => {
            if (error) {
                console.error(`Failed to kill PID ${pid}:`, error.message);
            } else {
                console.log(`✓ Successfully killed PID ${pid}`);
            }
        });
    });
});
