export default function createApp(express, bodyParser, createReadStream, crypto, http, mongoose) {
    const app = express();
    const filePath = import.meta.url.substring(process.platform === 'win32' ? 8 : 7);
    const userSchema = mongoose.Schema({
        login: String,
        password: String
    });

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
            connection = mongoose.createConnection();
            await new Promise((resolve, reject) => {
                connection.once('open', resolve);
                connection.once('error', reject);
                connection.openUri(connectionString, { useNewUrlParser: true });
            });

            const User = connection.model('User', userSchema, 'users');
            await User.create({ login, password });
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
