/**
 * Возвращает детерминированный HEX-цвет (#RRGGBB) по имени и фамилии.
 *
 * @param {string} firstName
 * @param {string} lastName
 * @param {Object} [opts]
 * @param {number} [opts.saturation=65]  // насыщенность 0..100
 * @param {number} [opts.lightness=45]   // светлота   0..100
 * @returns {string} цвет в формате #RRGGBB
 */
function avatarColor(firstName = '', lastName = '', opts = {}) {
    const { saturation = 65, lightness = 45 } = opts;

    // 1. Нормализация + склейка с разделителем,
    //    чтобы ("AB","C") и ("A","BC") не давали одинаковый хеш.
    const key = `${String(firstName).trim().toLowerCase()}|${String(lastName).trim().toLowerCase()}`;

    // 2. FNV-1a (32-bit)
    let hash = 0x811c9dc5;
    for (let i = 0; i < key.length; i++) {
        hash ^= key.charCodeAt(i);
        hash = Math.imul(hash, 0x01000193);
    }
    hash = hash >>> 0; // в беззнаковое 32-битное

    // 3. Hue из хеша — равномерное распределение по цветовому кругу
    const hue = hash % 360;

    // 4. HSL -> HEX
    return hslToHex(hue, saturation, lightness);
}

function hslToHex(h, s, l) {
    s /= 100;
    l /= 100;
    const k = n => (n + h / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    const f = n => {
        const channel = l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
        return Math.round(255 * channel)
            .toString(16)
            .padStart(2, '0');
    };
    return `#${f(0)}${f(8)}${f(4)}`;
}

// --- Примеры ---
console.log(avatarColor('Иван', 'Иванов'));
console.log(avatarColor('иван', 'иванов')); // тот же самый цвет
console.log(avatarColor('Анна', 'Смирнова'));
console.log(avatarColor('John', 'Doe'));