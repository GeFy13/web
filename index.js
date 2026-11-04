import express from 'express';
import bodyParser from 'body-parser';
import { createReadStream } from 'node:fs';
import crypto from 'node:crypto';
import http from 'node:http';
import mongoose from 'mongoose';
import appSrc from './app.js';

const app = appSrc(express, bodyParser, createReadStream, crypto, http, mongoose);

app.listen(process.env.PORT);
