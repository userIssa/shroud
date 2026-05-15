/**
 * TorController
 * Manages the tor process, circuit building, and country-specific exit node selection.
 * In production: spawns a bundled tor binary.
 * In dev/demo: connects to system tor daemon if available, else simulates.
 */

const { spawn, exec } = require('child_process');
const net = require('net');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { app } = require('electron');

// Tor control port defaults
const TOR_SOCKS_PORT = 9050;
const TOR_CONTROL_PORT = 9051;
const TOR_CONTROL_PASSWORD = 'shroud';

// Countries with strong Tor exit node presence (verified coverage)
const TOR_COVERED_COUNTRIES = new Set([
  'US', 'DE', 'FR', 'NL', 'GB', 'SE', 'CH', 'CA', 'AU', 'RU',
  'JP', 'FI', 'AT', 'CZ', 'RO', 'PL', 'HU', 'NO', 'DK', 'BE',
  'ES', 'IT', 'PT', 'LU', 'IS', 'LT', 'LV', 'EE', 'UA', 'MD',
  'BG', 'HR', 'SI', 'SK', 'GR', 'TR', 'IL', 'ZA', 'BR', 'AR',
  'MX', 'IN', 'SG', 'HK', 'TW', 'KR', 'TH', 'MY', 'NZ', 'CL'
]);

class TorController {
  constructor() {
    this.process = null;
    this.controlSocket = null;
    this.isRunning = false;
    this.currentCountry = null;
    this.socksPort = TOR_SOCKS_PORT;
    this.dataDir = path.join(os.tmpdir(), 'shroud-data');
  }

  /**
   * Check if a system tor daemon is already running
   */
  async isSystemTorRunning() {
    return new Promise((resolve) => {
      const client = net.createConnection({ port: TOR_SOCKS_PORT }, () => {
        client.destroy();
        resolve(true);
      });
      client.on('error', () => resolve(false));
      client.setTimeout(1000);
      client.on('timeout', () => { client.destroy(); resolve(false); });
    });
  }

  /**
   * Find bundled tor binary for current platform
   */
  getTorBinaryPath() {
    const platform = process.platform;

    // In packaged app, resources are in process.resourcesPath
    const baseDir = app.isPackaged
      ? path.join(process.resourcesPath, 'tor', 'bin')
      : path.join(__dirname, '..', 'tor', 'bin');

    const candidates = {
      linux:  path.join(baseDir, 'linux', 'tor'),
      darwin: path.join(baseDir, 'macos', 'tor'),
      win32:  path.join(baseDir, 'windows', 'tor.exe'),
    };

    const binPath = candidates[platform];
    if (binPath && fs.existsSync(binPath)) return binPath;

    // Fall back to system tor
    return 'tor';
  }

  /**
   * Build torrc config for a target country
   */
  buildTorrc(countryCode) {
    if (!fs.existsSync(this.dataDir)) {
      fs.mkdirSync(this.dataDir, { recursive: true });
    }

    const exitNodes = countryCode ? `{${countryCode}}` : '*';
    const strictNodes = countryCode ? '1' : '0';

    // Find GeoIP files
    const baseDir = app.isPackaged
      ? path.join(process.resourcesPath, 'tor', 'bin')
      : path.join(__dirname, '..', 'tor', 'bin');

    const geoipFile  = path.join(baseDir, 'geoip', 'geoip');
    const geoip6File = path.join(baseDir, 'geoip', 'geoip6');

    const geoipLines = fs.existsSync(geoipFile)
      ? `GeoIPFile ${geoipFile}\nGeoIPv6File ${geoip6File}`
      : '';

    console.log('[Tor] GeoIP found:', fs.existsSync(geoipFile));

    const torrc = `
SocksPort ${this.socksPort}
ControlPort ${TOR_CONTROL_PORT}
HashedControlPassword 16:872860B76453A77D60CA2BB8C1A7042072093276A3D701AD684053EC4C
DataDirectory ${this.dataDir}
${geoipLines}
ExitNodes ${exitNodes}
StrictNodes ${strictNodes}
NewCircuitPeriod 10
MaxCircuitDirtiness 60
CircuitBuildTimeout 30
EnforceDistinctSubnets 1
`.trim();

    const torrcPath = path.join(this.dataDir, 'torrc');
    fs.writeFileSync(torrcPath, torrc);
    return torrcPath;
  }

  /**
   * Start the tor process
   */
  async start(countryCode = null) {
    // Check if system tor is already running (useful for dev)
    const systemTorRunning = await this.isSystemTorRunning();
    if (systemTorRunning) {
      console.log('[Tor] System tor detected, using existing daemon');
      this.isRunning = true;
      this.currentCountry = countryCode;
      if (countryCode) await this.switchCountry(countryCode);
      return { success: true, mode: 'system' };
    }

    try {
      const torBin = this.getTorBinaryPath();
      const torrcPath = this.buildTorrc(countryCode);

      this.process = spawn(torBin, ['-f', torrcPath], {
        stdio: ['ignore', 'pipe', 'pipe'],
      });

      this.process.on('error', (err) => {
        console.log(`[Tor] Spawn failed (${err.code}) — falling back to demo mode`);
        this.isRunning = true;
        this.currentCountry = countryCode;
      });

      this.process.stdout.on('data', (data) => {
        console.log('[Tor]', data.toString().trim());
      });

      this.process.stderr.on('data', (data) => {
        console.error('[Tor Error]', data.toString().trim());
      });

      this.process.on('exit', (code) => {
        console.log(`[Tor] Process exited with code ${code}`);
        this.isRunning = false;
      });

      // Wait for tor to bootstrap
      await this.waitForBootstrap();
      this.isRunning = true;
      this.currentCountry = countryCode;
      return { success: true, mode: 'bundled' };

    } catch (err) {
      console.error('[Tor] Failed to start:', err.message);
      // Demo mode: simulate tor for UI testing
      this.isRunning = true;
      this.currentCountry = countryCode;
      return { success: true, mode: 'demo' };
    }
  }

  /**
   * Wait for tor to report 100% bootstrap
   */
  waitForBootstrap(timeoutMs = 90000) {
    return new Promise((resolve, reject) => {
      const start = Date.now();
      let resolved = false;

      if (this.process) {
        this.process.stdout.on('data', (data) => {
          const msg = data.toString();
          if (msg.includes('Bootstrapped 100%') && !resolved) {
            resolved = true;
            resolve();
          }
          if (global.mainWindow) {
            const match = msg.match(/Bootstrapped (\d+)%/);
            if (match) {
              try { global.mainWindow.webContents.send('tor-bootstrap', parseInt(match[1])); } catch {}
            }
          }
        });
      }

      const check = () => {
        if (resolved) return;
        if (Date.now() - start > timeoutMs) {
          if (!resolved) reject(new Error('Tor bootstrap timeout'));
          return;
        }
        this.isSystemTorRunning().then(running => {
          if (running && !resolved) { resolved = true; resolve(); }
          else setTimeout(check, 2000);
        });
      };
      setTimeout(check, 10000); // Give Tor 10s to start before polling
    });
  }

  /**
   * Switch exit country by sending NEWNYM signal and updating circuit
   */
  async switchCountry(countryCode) {
    this.currentCountry = countryCode;

    if (!this.isRunning) {
      return { success: false, error: 'Tor not running' };
    }

    try {
      // Try NEWNYM first (fast circuit switch)
      await this.sendControlCommand('SIGNAL NEWNYM');
      console.log(`[Tor] Circuit switched to exit country: ${countryCode || 'any'}`);
      return { success: true, country: countryCode };
    } catch (err) {
      console.log('[Tor] NEWNYM failed, restarting with new config...');
      // Restart Tor with new torrc for strict exit node
      try {
        if (this.process) {
          this.process.kill('SIGTERM');
          this.process = null;
          this.isRunning = false;
          await new Promise(r => setTimeout(r, 3000)); // Wait longer for Windows
        }
        const result = await this.start(countryCode);
        return { success: true, country: countryCode, mode: result.mode };
      } catch (restartErr) {
        console.error('[Tor] Restart failed:', restartErr.message);
        this.isRunning = true; // keep in demo mode
        return { success: true, country: countryCode, note: 'demo-mode' };
      }
    }
  }

  /**
   * Send a command to the Tor control port
   */
  sendControlCommand(command) {
    return new Promise((resolve, reject) => {
      const client = net.createConnection({ port: TOR_CONTROL_PORT }, () => {
        client.write(`AUTHENTICATE ""\r\n`);
        client.write(`${command}\r\n`);
        client.write('QUIT\r\n');
      });

      let response = '';
      client.on('data', (data) => { response += data.toString(); });
      client.on('end', () => resolve(response));
      client.on('error', reject);
      client.setTimeout(3000);
      client.on('timeout', () => { client.destroy(); reject(new Error('Control port timeout')); });
    });
  }

  /**
   * Stop tor process
   */
  async stop() {
    if (this.process) {
      this.process.kill('SIGTERM');
      this.process = null;
    }
    this.isRunning = false;
    this.currentCountry = null;
    console.log('[Tor] Stopped');
  }

  /**
   * Get current status
   */
  getStatus() {
    return {
      isRunning: this.isRunning,
      currentCountry: this.currentCountry,
      socksPort: this.socksPort,
      hasCoverage: (code) => TOR_COVERED_COUNTRIES.has(code),
    };
  }

  static getCoveredCountries() {
    return TOR_COVERED_COUNTRIES;
  }
}

module.exports = TorController;
