import { chromium } from 'playwright';

export default function createApp(express, bodyParser, createReadStream, crypto, http, https, MongoClient, pug) {
    const app = express();
    const filePath = import.meta.url.substring(process.platform === 'win32' ? 8 : 7);

    app.use((req, res, next) => {
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,OPTIONS,DELETE');
        res.setHeader('Access-Control-Allow-Headers', 'ngrok-skip-browser-warning');

        if (!req.path.startsWith('/wordpress') && req.path !== '/' && !req.path.endsWith('/') && !/\.[a-z0-9]+$/i.test(req.path)) {
            res.redirect(`${req.path}/${req.url.includes('?') ? req.url.substring(req.url.indexOf('?')) : ''}`);
            return;
        }

        next();
    });

    // Proxy WordPress requests before body parsers so uploads and request bodies stream unchanged.
    app.use('/wordpress', (req, res) => {
        const origin = process.env.WORDPRESS_ORIGIN;
        if (!origin) {
            res.status(503).send('WORDPRESS_ORIGIN is not configured');
            return;
        }

        let target;
        try {
            const base = new URL(origin);
            if (base.protocol !== 'https:') {
                res.status(500).send('WORDPRESS_ORIGIN must use HTTPS');
                return;
            }
            const requestPath = req.originalUrl.replace(/^\/wordpress(?=\/|$)/, '') || '/';
            target = new URL(requestPath, base);
        } catch {
            res.status(500).send('WORDPRESS_ORIGIN is invalid');
            return;
        }

        const proxyRequest = https.request(target, {
            method: req.method,
            headers: {
                ...req.headers,
                host: target.host,
                'x-forwarded-host': req.get('host'),
                'x-forwarded-proto': req.get('x-forwarded-proto') || req.protocol,
                'ngrok-skip-browser-warning': '1'
            }
        }, (proxyResponse) => {
            const headers = { ...proxyResponse.headers };
            if (headers.location) {
                try {
                    const redirect = new URL(headers.location, target);
                    const isWordPressHost =
                        redirect.origin === target.origin ||
                        redirect.host === req.get('host');

                    if (isWordPressHost) {
                        const wordpressPath = redirect.pathname.startsWith('/wordpress/')
                            ? redirect.pathname
                            : '/wordpress' + (redirect.pathname.startsWith('/') ? redirect.pathname : '/' + redirect.pathname);

                        headers.location = wordpressPath + redirect.search + redirect.hash;
                    }
                } catch {
                    // Preserve non-URL Location headers unchanged.
                }
            }
            res.writeHead(proxyResponse.statusCode || 502, headers);
            proxyResponse.pipe(res);
        });

        proxyRequest.on('error', (error) => {
            if (!res.headersSent) res.status(502).send('WordPress proxy error: ' + error.message);
            else res.end();
        });
        req.pipe(proxyRequest);
    });

    app.use(bodyParser.urlencoded({ extended: false }));
    app.use(bodyParser.json());

    app.get('/login/', (req, res) => {
        res.send('b528c14c-dcc3-4921-816b-e1e62683ab80');
    });

    app.post('/render/', renderTemplate);

    app.get('/test/', async (req, res) => {
        const address = req.query.URL;

        if (!address) {
            res.status(400).type('text/plain').send('Query parameter URL is required');
            return;
        }

        let browser;

        try {
            browser = await chromium.launch({
                headless: true,
                executablePath: '/home/runner/workspace/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome'
            });

            const page = await browser.newPage();
            await page.goto(address, { waitUntil: 'networkidle', timeout: 30000 });

            await page.locator('#bt').click();

            await page.waitForFunction(() => {
                const input = document.querySelector('#inp');
                return input && input.value.trim() !== '';
            }, { timeout: 15000 });

            const result = await page.locator('#inp').inputValue();

            res.type('text/plain').send(result);

        } catch (error) {
            res.status(500).type('text/plain').send(error.message);
        } finally {
            if (browser) {
                await browser.close();
            }
        }
    });

    async function renderTemplate(req, res, next) {
        const address = req.query.addr;
        const { random2, random3 } = req.body || {};

        if (!address) {
            res.status(400).send('Query parameter addr is required');
            return;
        }

        if (random2 === undefined || random3 === undefined) {
            res.status(400).send('JSON body must contain random2 and random3');
            return;
        }

        try {
            const templateUrl = new URL(address);
            if (!['http:', 'https:'].includes(templateUrl.protocol)) {
                res.status(400).send('Only HTTP and HTTPS template URLs are supported');
                return;
            }

            const response = await fetch(templateUrl);
            if (!response.ok) {
                res.status(502).send(`Template request failed: ${response.status} ${response.statusText}`);
                return;
            }

            const template = await response.text();
            const html = pug.render(template, { random2, random3 });
            res.type('html').send(html);
        } catch (error) {
            next(error);
        }
    }

    app.get('/code/', (req, res, next) => {
        const stream = createReadStream(filePath);
        stream.on('error', next);
        stream.pipe(res);
    });

    app.get('/sha1/:input', (req, res) => {
        const hash = crypto.createHash('sha1').update(String(req.params.input)).digest('hex');
        res.send(hash);
    });

    app.post('/insert/', insertUser);
    app.get('/req/', requestResource);
    app.post('/req/', requestResource);

    app.all(/.*/, (req, res) => {
        res.send('b528c14c-dcc3-4921-816b-e1e62683ab80');
    });

    function requestResource(req, res) {
        const address = req.query.addr || req.body.addr;

        if (!address) {
            res.status(400).send('Query parameter addr is required');
            return;
        }

        http.get(address, (response) => {
            response.on('error', (error) => {
                if (!res.headersSent) {
                    res.status(502).send(error.message);
                } else {
                    res.end();
                }
            });
            response.pipe(res);
        }).on('error', (error) => {
            res.status(502).send(error.message);
        });
    }

    async function insertUser(req, res, next) {
        const { login, password, URL: connectionString } = req.body;

        if (!login || !password || !connectionString) {
            res.status(400).send('Body parameters login, password and URL are required');
            return;
        }

        let connection;

        try {
            connection = new MongoClient(connectionString, { useNewUrlParser: true });
            await connection.connect();
            await connection.db().collection('users').insertOne({ login, password });
            res.sendStatus(200);
        } catch (error) {
            next(error);
        } finally {
            if (connection) {
                await connection.close();
            }
        }
    }

    app.use((error, req, res, next) => {
        if (res.headersSent) {
            next(error);
            return;
        }

        res.status(500).send(error.message);
    });

    return app;
}
