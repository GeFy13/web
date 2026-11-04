export default function createApp(express, bodyParser, createReadStream, crypto, http) {
    const app = express();
    const filePath = import.meta.url.substring(process.platform === 'win32' ? 8 : 7);

    app.use((req, res, next) => {
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,OPTIONS,DELETE');
        res.setHeader('Access-Control-Allow-Headers', 'ngrok-skip-browser-warning');

        if (req.path !== '/' && !req.path.endsWith('/')) {
            res.redirect(`${req.path}/${req.url.includes('?') ? req.url.substring(req.url.indexOf('?')) : ''}`);
            return;
        }

        next();
    });

    app.use(bodyParser.urlencoded({ extended: false }));

    app.get('/login/', (req, res) => {
        res.send('b528c14c-dcc3-4921-816b-e1e62683ab80');
    });

    app.get('/code/', (req, res, next) => {
        const stream = createReadStream(filePath);
        stream.on('error', next);
        stream.pipe(res);
    });

    app.get('/sha1/:input/', (req, res) => {
        const hash = crypto.createHash('sha1').update(req.params.input).digest('hex');
        res.send(hash);
    });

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

    app.use((error, req, res, next) => {
        if (res.headersSent) {
            next(error);
            return;
        }

        res.status(500).send(error.message);
    });

    return app;
}
