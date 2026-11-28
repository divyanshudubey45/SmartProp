import 'dotenv/config';
import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { MongoClient, ObjectId } from 'mongodb';

const backendRoot = resolve(fileURLToPath(new URL('.', import.meta.url)));
const frontendRoot = resolve(backendRoot, '../frontend');
const port = Number(process.env.PORT) || 3000;
const mongoUri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017';
const mongoDbName = process.env.MONGODB_DB || 'smartprop';
const sessionLifetimeSeconds = 7 * 24 * 60 * 60;
const sessionCookie = 'smartprop_session';
const scrypt = promisify(scryptCallback);
const mongoClient = new MongoClient(mongoUri, { serverSelectionTimeoutMS: 5000 });

let database;
let users;
let sessions;
let properties;
let favorites;
let compares;
let visits;
let messages;

const seedProperties = [
    { _id: '1', title: 'Modern 2 BHK Apartment', location: 'Kolar Road, Bhopal', price_lakh: 42, type: 'Apartment', bhk: '2 BHK', area_sqft: 1200, floor: '3rd Floor', age_years: 5, availability: 'Ready to Move', estimated_price_lakh: 44 },
    { _id: '2', title: 'Premium Family Villa', location: 'Vijay Nagar, Indore', price_lakh: 78, type: 'Villa', bhk: '3 BHK', area_sqft: 1850, floor: 'Ground + 1', age_years: 3, availability: 'Ready to Move', estimated_price_lakh: 81 },
    { _id: '3', title: 'Spacious Independent House', location: 'Arera Colony, Bhopal', price_lakh: 55, type: 'House', bhk: '3 BHK', area_sqft: 1650, floor: 'Ground Floor', age_years: 7, availability: 'Ready to Move', estimated_price_lakh: 57 },
    { _id: '4', title: 'Affordable City Apartment', location: 'Rau, Indore', price_lakh: 32, type: 'Apartment', bhk: '2 BHK', area_sqft: 1050, floor: '2nd Floor', age_years: 4, availability: 'Ready to Move', estimated_price_lakh: 34 }
];

async function initializeDatabase() {
    await Promise.all([
        users.createIndex({ email: 1 }, { unique: true }),
        sessions.createIndex({ token_hash: 1 }, { unique: true }),
        sessions.createIndex({ expires_at: 1 }, { expireAfterSeconds: 0 }),
        properties.createIndex({ seller_id: 1, created_at: -1 }),
        favorites.createIndex({ user_id: 1, property_id: 1 }, { unique: true }),
        compares.createIndex({ user_id: 1 }, { unique: true }),
        visits.createIndex({ user_id: 1, visit_date: 1 }),
        messages.createIndex({ user_id: 1, created_at: -1 })
    ]);

    for (const property of seedProperties) {
        await properties.updateOne(
            { _id: property._id },
            { $setOnInsert: { ...property, seller_id: null, created_at: new Date() } },
            { upsert: true }
        );
    }
}

function publicUser(user) {
    return {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role
    };
}

function calculateMatch(property, preferences = {}) {
    let score = 0;
    let weight = 0;
    const location = String(preferences.location || '').trim().toLowerCase();
    const type = String(preferences.type || '').trim();
    const maxBudget = Number(preferences.maxBudget);
    const bhk = String(preferences.bhk || '').trim().toLowerCase();
    if (location) { weight += 35; if (String(property.location || '').toLowerCase().includes(location)) score += 35; }
    if (type) { weight += 20; if (property.type === type) score += 20; }
    if (Number.isFinite(maxBudget) && maxBudget > 0) { weight += 30; if (Number(property.price_lakh) <= maxBudget) score += 30; }
    if (bhk) { weight += 15; if (String(property.bhk || '').toLowerCase().includes(bhk)) score += 15; }
    return weight ? Math.round(score / weight * 100) : null;
}

function publicProperty(property) {
    const { _id, seller_id, ...fields } = property;
    return { id: String(_id), ...fields };
}

function sendJson(response, status, payload, headers = {}) {
    response.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        ...headers
    });
    response.end(JSON.stringify(payload));
}

function cookieValue(request, name) {
    const cookies = request.headers.cookie || '';
    const item = cookies.split(';').map(value => value.trim()).find(value => value.startsWith(`${name}=`));
    return item ? item.slice(name.length + 1) : null;
}

function hashToken(token) {
    return createHash('sha256').update(token).digest('hex');
}

async function currentUser(request) {
    const token = cookieValue(request, sessionCookie);
    if (!token) return null;

    const session = await sessions.findOne({
        token_hash: hashToken(token),
        expires_at: { $gt: new Date() }
    });
    if (!session) return null;

    const user = await users.findOne({ _id: session.user_id });
    return user ? publicUser(user) : null;
}

function createSessionCookie(token) {
    return `${sessionCookie}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${sessionLifetimeSeconds}${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`;
}

async function createSession(userId) {
    const token = randomBytes(32).toString('base64url');
    await sessions.insertOne({
        token_hash: hashToken(token),
        user_id: userId,
        expires_at: new Date(Date.now() + sessionLifetimeSeconds * 1000)
    });
    return createSessionCookie(token);
}

async function readJson(request) {
    let body = '';
    for await (const chunk of request) {
        body += chunk;
        if (body.length > 4 * 1024 * 1024) throw new Error('Request body is too large.');
    }
    return JSON.parse(body || '{}');
}

function validateProperty(body) {
    const title = String(body.title || '').trim();
    const location = String(body.location || '').trim();
    const type = String(body.type || '');
    const bhk = String(body.bhk || '').trim();
    const floor = String(body.floor || '').trim();
    const availability = String(body.availability || '').trim();
    const price = Number(body.price_lakh);
    const area = Number(body.area_sqft);
    const age = Number(body.age_years);
    if (!title || !location || !bhk || !floor || !availability ||
        !['Apartment', 'Villa', 'House', 'Plot'].includes(type) ||
        !Number.isFinite(price) || price <= 0 || !Number.isInteger(area) || area <= 0 ||
        !Number.isInteger(age) || age < 0) {
        return { error: 'Enter valid values for all property fields.' };
    }
    const imageData = typeof body.image_data === 'string' ? body.image_data : '';
    if (imageData && (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(imageData) || imageData.length > 2_800_000)) {
        return { error: 'Upload a valid PNG, JPG or WebP image under 2 MB.' };
    }
    return {
        values: {
            title,
            location,
            price_lakh: price,
            type,
            bhk,
            area_sqft: area,
            floor,
            age_years: age,
            availability,
            ...(imageData ? { image_data: imageData } : {})
        }
    };
}

async function removePropertyReferences(propertyId) {
    await Promise.all([
        favorites.deleteMany({ property_id: propertyId }),
        compares.updateMany({ property_ids: propertyId }, { $pull: { property_ids: propertyId } }),
        visits.deleteMany({ property_id: propertyId }),
        messages.deleteMany({ property_id: propertyId })
    ]);
}

async function handleApi(request, response, url) {
    if (request.method === 'GET' && url.pathname === '/api/properties') {
        const query = {
            location: url.searchParams.get('location') || '',
            type: url.searchParams.get('type') || '',
            maxBudget: url.searchParams.get('maxBudget') || (url.searchParams.get('budget') === '101' ? '' : url.searchParams.get('budget') || ''),
            bhk: url.searchParams.get('bhk') || ''
        };
        const items = await properties.find({}).sort({ created_at: 1, _id: 1 }).toArray();
        const result = items.map(item => {
            const { match_percent: legacyFixedMatch, ...value } = publicProperty(item);
            const match = calculateMatch(item, query);
            return { ...value, estimated_price_lakh: item.price_lakh,
                ...(match === null ? {} : { match_percent: match }) };
        });
        sendJson(response, 200, result);
        return;
    }

    const propertyMatch = url.pathname.match(/^\/api\/properties\/([^/]+)$/);
    if (request.method === 'GET' && propertyMatch) {
        const property = await properties.findOne({ _id: decodeURIComponent(propertyMatch[1]) });
        sendJson(response, property ? 200 : 404, property ? publicProperty(property) : { error: 'Property not found.' });
        return;
    }

    if (request.method === 'GET' && url.pathname === '/api/auth/me') {
        sendJson(response, 200, { user: await currentUser(request) });
        return;
    }

    if (request.method === 'POST' && url.pathname === '/api/auth/register') {
        const body = await readJson(request);
        const name = String(body.name || '').trim();
        const email = String(body.email || '').trim().toLowerCase();
        const phone = String(body.phone || '').trim();
        const password = String(body.password || '');
        const role = String(body.role || '');
        if (!name || !phone || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            sendJson(response, 400, { error: 'Enter a valid name, email, and phone number.' });
            return;
        }
        if (password.length < 8) {
            sendJson(response, 400, { error: 'Password must be at least 8 characters.' });
            return;
        }
        if (!['buyer', 'seller'].includes(role)) {
            sendJson(response, 400, { error: 'Select Buyer or Seller.' });
            return;
        }

        const salt = randomBytes(16).toString('hex');
        const passwordHash = (await scrypt(password, salt, 64)).toString('hex');
        try {
            const result = await users.insertOne({
                name,
                email,
                phone,
                password_hash: passwordHash,
                password_salt: salt,
                role,
                created_at: new Date()
            });
            const user = await users.findOne({ _id: result.insertedId });
            sendJson(response, 201, { user: publicUser(user) }, {
                'Set-Cookie': await createSession(result.insertedId)
            });
        } catch (error) {
            if (error.code === 11000) {
                sendJson(response, 409, { error: 'An account with this email already exists.' });
                return;
            }
            throw error;
        }
        return;
    }

    if (request.method === 'POST' && url.pathname === '/api/auth/login') {
        const body = await readJson(request);
        const email = String(body.email || '').trim().toLowerCase();
        const password = String(body.password || '');
        const account = await users.findOne({ email });
        if (!account) {
            sendJson(response, 401, { error: 'Invalid email or password.' });
            return;
        }
        const candidate = await scrypt(password, account.password_salt, 64);
        if (!timingSafeEqual(candidate, Buffer.from(account.password_hash, 'hex'))) {
            sendJson(response, 401, { error: 'Invalid email or password.' });
            return;
        }
        sendJson(response, 200, { user: publicUser(account) }, {
            'Set-Cookie': await createSession(account._id)
        });
        return;
    }

    if (request.method === 'POST' && url.pathname === '/api/auth/logout') {
        const token = cookieValue(request, sessionCookie);
        if (token) await sessions.deleteOne({ token_hash: hashToken(token) });
        sendJson(response, 200, { ok: true }, {
            'Set-Cookie': `${sessionCookie}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`
        });
        return;
    }

    const user = await currentUser(request);
    if (!user) {
        sendJson(response, 401, { error: 'Please log in to continue.' });
        return;
    }

    if (url.pathname === '/api/my/properties' && request.method === 'GET') {
        if (user.role !== 'seller') {
            sendJson(response, 403, { error: 'Seller access required.' });
            return;
        }
        const items = await properties.find({ seller_id: user.id }).sort({ created_at: -1, _id: -1 }).toArray();
        sendJson(response, 200, items.map(publicProperty));
        return;
    }

    if (url.pathname === '/api/properties' && request.method === 'POST') {
        if (user.role !== 'seller') {
            sendJson(response, 403, { error: 'Seller access required.' });
            return;
        }
        const property = validateProperty(await readJson(request));
        if (property.error) {
            sendJson(response, 400, { error: property.error });
            return;
        }
        const id = new ObjectId().toHexString();
        await properties.insertOne({
            _id: id,
            ...property.values,
            estimated_price_lakh: property.values.price_lakh,
            seller_id: user.id,
            created_at: new Date()
        });
        sendJson(response, 201, { id });
        return;
    }

    if (propertyMatch && (request.method === 'PUT' || request.method === 'DELETE')) {
        if (user.role !== 'seller') {
            sendJson(response, 403, { error: 'Seller access required.' });
            return;
        }
        const propertyId = decodeURIComponent(propertyMatch[1]);
        const ownedProperty = await properties.findOne({ _id: propertyId, seller_id: user.id });
        if (!ownedProperty) {
            sendJson(response, 404, { error: 'Your property was not found.' });
            return;
        }
        if (request.method === 'DELETE') {
            await properties.deleteOne({ _id: propertyId, seller_id: user.id });
            await removePropertyReferences(propertyId);
            sendJson(response, 200, { ok: true });
            return;
        }
        const property = validateProperty(await readJson(request));
        if (property.error) {
            sendJson(response, 400, { error: property.error });
            return;
        }
        await properties.updateOne({ _id: propertyId, seller_id: user.id }, {
            $set: {
                ...property.values,
                estimated_price_lakh: property.values.price_lakh,
                updated_at: new Date()
            }
        });
        sendJson(response, 200, { ok: true });
        return;
    }

    if (url.pathname === '/api/seller/messages' && request.method === 'GET') {
        if (user.role !== 'seller') {
            sendJson(response, 403, { error: 'Seller access required.' });
            return;
        }
        const saved = await messages.find({ receiver_id: user.id }).sort({ created_at: -1 }).toArray();
        const propertyIds = [...new Set(saved.map(item => item.property_id))];
        const buyerIds = [...new Set(saved.map(item => item.sender_id).filter(Boolean))];
        const [propertyItems, buyerItems] = await Promise.all([
            properties.find({ _id: { $in: propertyIds }, seller_id: user.id }).toArray(),
            users.find({ _id: { $in: buyerIds.map(id => new ObjectId(id)) } }).toArray()
        ]);
        const propertyMap = new Map(propertyItems.map(item => [String(item._id), item]));
        const buyerMap = new Map(buyerItems.map(item => [String(item._id), item]));
        sendJson(response, 200, saved.map(item => {
            const property = propertyMap.get(item.property_id);
            const buyer = buyerMap.get(item.sender_id);
            if (!property) return null;
            return { id: item._id.toString(), propertyId: item.property_id, propertyTitle: property.title,
                message: item.message, time: item.created_at, buyerName: buyer?.name || 'Buyer',
                buyerEmail: buyer?.email || '', unread: item.unread !== false };
        }).filter(Boolean));
        return;
    }

    const replyMatch = url.pathname.match(/^\/api\/messages\/([^/]+)\/reply$/);
    if (replyMatch && request.method === 'POST') {
        if (user.role !== 'seller') {
            sendJson(response, 403, { error: 'Seller access required.' });
            return;
        }
        const replyId = decodeURIComponent(replyMatch[1]);
        if (!ObjectId.isValid(replyId)) { sendJson(response, 404, { error: 'Enquiry not found.' }); return; }
        const original = await messages.findOne({ _id: new ObjectId(replyId), receiver_id: user.id });
        if (!original) {
            sendJson(response, 404, { error: 'Enquiry not found.' });
            return;
        }
        const body = await readJson(request);
        const reply = String(body.message || '').trim();
        if (!reply || reply.length > 4000) {
            sendJson(response, 400, { error: 'Reply must be between 1 and 4000 characters.' });
            return;
        }
        const result = await messages.insertOne({ sender_id: user.id, receiver_id: original.sender_id,
            property_id: original.property_id, message: reply, unread: true, created_at: new Date(), reply_to: original._id });
        await messages.updateOne({ _id: original._id }, { $set: { unread: false } });
        sendJson(response, 201, { id: result.insertedId.toString() });
        return;
    }

    if (request.method === 'PUT' && url.pathname === '/api/profile') {
        const body = await readJson(request);
        const name = String(body.name || '').trim();
        const email = String(body.email || '').trim().toLowerCase();
        const phone = String(body.phone || '').trim();
        if (!name || !phone || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            sendJson(response, 400, { error: 'Enter a valid name, email, and phone number.' });
            return;
        }
        try {
            await users.updateOne({ _id: new ObjectId(user.id) }, { $set: { name, email, phone } });
        } catch (error) {
            if (error.code === 11000) {
                sendJson(response, 409, { error: 'An account with this email already exists.' });
                return;
            }
            throw error;
        }
        const updatedUser = await users.findOne({ _id: new ObjectId(user.id) });
        sendJson(response, 200, { user: publicUser(updatedUser) });
        return;
    }

    if (request.method === 'PUT' && url.pathname === '/api/password') {
        const body = await readJson(request);
        const currentPassword = String(body.currentPassword || '');
        const newPassword = String(body.newPassword || '');
        const account = await users.findOne({ _id: new ObjectId(user.id) });
        const candidate = await scrypt(currentPassword, account.password_salt, 64);
        if (!timingSafeEqual(candidate, Buffer.from(account.password_hash, 'hex'))) {
            sendJson(response, 400, { error: 'Current password is incorrect.' });
            return;
        }
        if (newPassword.length < 8) {
            sendJson(response, 400, { error: 'New password must be at least 8 characters.' });
            return;
        }
        const salt = randomBytes(16).toString('hex');
        const passwordHash = (await scrypt(newPassword, salt, 64)).toString('hex');
        await users.updateOne({ _id: new ObjectId(user.id) }, {
            $set: { password_hash: passwordHash, password_salt: salt }
        });
        const token = cookieValue(request, sessionCookie);
        await sessions.deleteMany({
            user_id: new ObjectId(user.id),
            token_hash: { $ne: hashToken(token) }
        });
        sendJson(response, 200, { ok: true });
        return;
    }

    if (url.pathname === '/api/favorites' && request.method === 'GET') {
        const saved = await favorites.find({ user_id: user.id }).sort({ created_at: -1 }).toArray();
        const propertyIds = saved.map(item => item.property_id);
        const propertyItems = await properties.find({ _id: { $in: propertyIds } }).toArray();
        const propertyMap = new Map(propertyItems.map(item => [String(item._id), item]));
        sendJson(response, 200, saved.map(item => {
            const property = propertyMap.get(item.property_id);
            return property ? publicProperty({ ...property, favorite_at: item.created_at }) : null;
        }).filter(Boolean));
        return;
    }

    if (url.pathname === '/api/favorites' && request.method === 'POST') {
        const body = await readJson(request);
        const propertyId = String(body.propertyId || '');
        if (!await properties.findOne({ _id: propertyId })) {
            sendJson(response, 404, { error: 'Property not found.' });
            return;
        }
        await favorites.updateOne({ user_id: user.id, property_id: propertyId }, {
            $setOnInsert: { user_id: user.id, property_id: propertyId, created_at: new Date() }
        }, { upsert: true });
        sendJson(response, 201, { ok: true });
        return;
    }

    const favoriteMatch = url.pathname.match(/^\/api\/favorites\/([^/]+)$/);
    if (request.method === 'DELETE' && favoriteMatch) {
        await favorites.deleteOne({ user_id: user.id, property_id: decodeURIComponent(favoriteMatch[1]) });
        sendJson(response, 200, { ok: true });
        return;
    }

    if (url.pathname === '/api/compare' && request.method === 'GET') {
        const saved = await compares.findOne({ user_id: user.id });
        const propertyIds = saved?.property_ids || [];
        const propertyItems = await properties.find({ _id: { $in: propertyIds } }).toArray();
        const propertyMap = new Map(propertyItems.map(item => [String(item._id), item]));
        sendJson(response, 200, propertyIds.map(id => propertyMap.get(id)).filter(Boolean).map(publicProperty));
        return;
    }

    if (url.pathname === '/api/compare' && request.method === 'PUT') {
        const body = await readJson(request);
        if (!Array.isArray(body.propertyIds) || body.propertyIds.length > 3) {
            sendJson(response, 400, { error: 'Select up to three properties to compare.' });
            return;
        }
        const propertyIds = body.propertyIds.map(id => String(id));
        if (new Set(propertyIds).size !== propertyIds.length ||
            await properties.countDocuments({ _id: { $in: propertyIds } }) !== propertyIds.length) {
            sendJson(response, 400, { error: 'One or more selected properties are invalid.' });
            return;
        }
        await compares.updateOne({ user_id: user.id }, {
            $set: { user_id: user.id, property_ids: propertyIds, updated_at: new Date() }
        }, { upsert: true });
        sendJson(response, 200, { ok: true });
        return;
    }

    if (url.pathname === '/api/visits' && request.method === 'GET') {
        const saved = await visits.find({ user_id: user.id }).sort({ visit_date: 1, visit_time: 1 }).toArray();
        const propertyIds = saved.map(item => item.property_id);
        const propertyItems = await properties.find({ _id: { $in: propertyIds } }).toArray();
        const propertyMap = new Map(propertyItems.map(item => [String(item._id), item]));
        sendJson(response, 200, saved.map(item => {
            const property = propertyMap.get(item.property_id);
            if (!property) return null;
            return {
                id: item._id.toString(),
                propertyId: item.property_id,
                title: property.title,
                location: property.location,
                date: item.visit_date,
                time: item.visit_time,
                status: item.status
            };
        }).filter(Boolean));
        return;
    }

    if (url.pathname === '/api/visits' && request.method === 'POST') {
        const body = await readJson(request);
        const propertyId = String(body.propertyId || '');
        const date = String(body.date || '');
        const time = String(body.time || '').trim();
        if (!await properties.findOne({ _id: propertyId })) {
            sendJson(response, 404, { error: 'Property not found.' });
            return;
        }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !time || time.length > 30) {
            sendJson(response, 400, { error: 'Choose a valid visit date and time.' });
            return;
        }
        const result = await visits.insertOne({
            user_id: user.id,
            property_id: propertyId,
            visit_date: date,
            visit_time: time,
            status: 'Scheduled',
            created_at: new Date()
        });
        sendJson(response, 201, { id: result.insertedId.toString() });
        return;
    }

    const visitMatch = url.pathname.match(/^\/api\/visits\/([^/]+)$/);
    if (request.method === 'DELETE' && visitMatch) {
        const visitId = decodeURIComponent(visitMatch[1]);
        if (!ObjectId.isValid(visitId)) {
            sendJson(response, 404, { error: 'Visit not found.' });
            return;
        }
        await visits.deleteOne({ _id: new ObjectId(visitId), user_id: user.id });
        sendJson(response, 200, { ok: true });
        return;
    }

    if (url.pathname === '/api/messages' && request.method === 'GET') {
        const saved = await messages.find({ $or: [{ sender_id: user.id }, { receiver_id: user.id }, { user_id: user.id }] }).sort({ created_at: -1 }).toArray();
        const propertyIds = [...new Set(saved.map(item => item.property_id))];
        const propertyItems = await properties.find({ _id: { $in: propertyIds } }).toArray();
        const propertyMap = new Map(propertyItems.map(item => [String(item._id), item]));
        const otherIds = [...new Set(saved.map(item => item.sender_id === user.id ? item.receiver_id : item.sender_id).filter(Boolean))];
        const otherUsers = await users.find({ _id: { $in: otherIds.map(id => new ObjectId(id)) } }).toArray();
        const userMap = new Map(otherUsers.map(item => [String(item._id), item]));
        sendJson(response, 200, saved.map(item => {
            const property = propertyMap.get(item.property_id);
            if (!property) return null;
            const otherId = item.sender_id === user.id ? item.receiver_id : item.sender_id;
            const other = userMap.get(otherId);
            return { id: item._id.toString(), propertyId: item.property_id, propertyTitle: property.title,
                location: property.location, message: item.message, time: item.created_at,
                unread: item.unread !== false, seller: other?.name || 'Property Seller',
                direction: item.sender_id === user.id ? 'sent' : 'received' };
        }).filter(Boolean));
        return;
    }

    if (url.pathname === '/api/messages' && request.method === 'POST') {
        if (user.role !== 'buyer') {
            sendJson(response, 403, { error: 'Only buyers can send property enquiries.' });
            return;
        }
        const body = await readJson(request);
        const propertyId = String(body.propertyId || '');
        const message = String(body.message || '').trim();
        const property = await properties.findOne({ _id: propertyId });
        if (!property) {
            sendJson(response, 404, { error: 'Property not found.' });
            return;
        }
        if (!property.seller_id) {
            sendJson(response, 400, { error: 'This is a sample listing and has no registered seller account. Try a seller-added property.' });
            return;
        }
        if (!message || message.length > 4000) {
            sendJson(response, 400, { error: 'Message must be between 1 and 4000 characters.' });
            return;
        }
        const result = await messages.insertOne({ sender_id: user.id, receiver_id: property.seller_id,
            property_id: propertyId, message, unread: true, created_at: new Date() });
        sendJson(response, 201, { id: result.insertedId.toString() });
        return;
    }

    sendJson(response, 404, { error: 'API endpoint not found.' });
}

const contentTypes = {
    '.css': 'text/css; charset=utf-8',
    '.html': 'text/html; charset=utf-8',
    '.jpeg': 'image/jpeg',
    '.jpg': 'image/jpeg',
    '.js': 'text/javascript; charset=utf-8',
    '.png': 'image/png',
    '.svg': 'image/svg+xml',
    '.webp': 'image/webp'
};

function serveStatic(request, response, url) {
    let pathname;
    try {
        pathname = decodeURIComponent(url.pathname);
    } catch {
        response.writeHead(400).end('Bad request');
        return;
    }
    if (pathname === '/') pathname = '/main.html';
    if (pathname === '/index.html') {
        response.writeHead(302, { Location: '/main.html' }).end();
        return;
    }
    if (pathname.split('/').some(segment => segment.startsWith('.'))) {
        response.writeHead(404).end('Not found');
        return;
    }
    const filePath = resolve(frontendRoot, `.${pathname}`);
    if (!filePath.startsWith(`${frontendRoot}${sep}`)) {
        response.writeHead(403).end('Forbidden');
        return;
    }
    const contentType = contentTypes[extname(filePath).toLowerCase()];
    if (!contentType) {
        response.writeHead(404).end('Not found');
        return;
    }
    try {
        if (!statSync(filePath).isFile()) throw new Error('Not a file');
    } catch {
        response.writeHead(404).end('Not found');
        return;
    }
    response.writeHead(200, { 'Content-Type': contentType });
    if (request.method === 'HEAD') response.end();
    else createReadStream(filePath).pipe(response);
}

const server = createServer(async (request, response) => {
    const url = new URL(request.url, `http://${request.headers.host || 'localhost'}`);
    try {
        if (url.pathname.startsWith('/api/')) {
            await handleApi(request, response, url);
        } else if (request.method === 'GET' || request.method === 'HEAD') {
            serveStatic(request, response, url);
        } else {
            sendJson(response, 405, { error: 'Method not allowed.' });
        }
    } catch (error) {
        console.error(error);
        const status = error.message === 'Request body is too large.'
            ? 413
            : error instanceof SyntaxError ? 400 : 500;
        sendJson(response, status, {
            error: status === 413
                ? error.message
                : status === 400 ? 'Request body must be valid JSON.' : 'The request could not be processed.'
        });
    }
});

async function start() {
    try {
        await mongoClient.connect();
        database = mongoClient.db(mongoDbName);
        users = database.collection('users');
        sessions = database.collection('sessions');
        properties = database.collection('properties');
        favorites = database.collection('favorites');
        compares = database.collection('compares');
        visits = database.collection('visits');
        messages = database.collection('messages');
        await initializeDatabase();
        server.listen(port, () => {
            console.log(`SmartProp running at http://localhost:${port}/main.html`);
            console.log(`MongoDB database: ${mongoDbName}`);
        });
    } catch (error) {
        console.error('Unable to connect to MongoDB. Set MONGODB_URI in .env and confirm the database is reachable.');
        console.error(error.message);
        await mongoClient.close().catch(() => {});
        process.exitCode = 1;
    }
}

start();

for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, () => server.close(async () => {
        await mongoClient.close();
        process.exit(0);
    }));
}
