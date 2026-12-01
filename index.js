import express from 'express';
import bodyParser from 'body-parser';
import { createReadStream } from 'node:fs';
import crypto from 'node:crypto';
import http from 'node:http';
import https from 'node:https';
import mongodb from 'mongodb';
import pug from 'pug';
import appSrc from './app.js';

const { MongoClient } = mongodb;
const app = appSrc(express, bodyParser, createReadStream, crypto, http, https, MongoClient, pug);

app.listen(process.env.PORT);
