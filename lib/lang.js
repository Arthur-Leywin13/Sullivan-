const translations = {
    en: {
        mainMenu: 'Main menu',
        language: 'Language',
        languageSelected: 'Language: English',
        profile: 'My Profile',
        makePost: 'Make Post',
        scheduledPost: 'Scheduled Post',
        dashboard: 'My Dashboard',
        pricing: 'Pricing',
        support: 'Support',
        about: 'About',
        developer: 'Developer',
        topUp: 'Top Up',
        chooseLanguage: 'Choose language'
    },
    fr: {
        mainMenu: 'Menu principal',
        language: 'Langue',
        languageSelected: 'Langue : Français',
        profile: 'Mon profil',
        makePost: 'Créer un post',
        scheduledPost: 'Post programmé',
        dashboard: 'Mon tableau de bord',
        pricing: 'Tarifs',
        support: 'Support',
        about: 'À propos',
        developer: 'Développeur',
        topUp: 'Recharger',
        chooseLanguage: 'Choisir la langue'
    },
    es: {
        mainMenu: 'Menú principal',
        language: 'Idioma',
        languageSelected: 'Idioma: Español',
        profile: 'Mi perfil',
        makePost: 'Crear publicación',
        scheduledPost: 'Publicación programada',
        dashboard: 'Mi panel',
        pricing: 'Precios',
        support: 'Soporte',
        about: 'Acerca de',
        developer: 'Desarrollador',
        topUp: 'Recargar',
        chooseLanguage: 'Elegir idioma'
    },
    hi: {
        mainMenu: 'मुख्य मेनू',
        language: 'भाषा',
        languageSelected: 'भाषा: हिन्दी',
        profile: 'मेरी प्रोफ़ाइल',
        makePost: 'पोस्ट बनाएं',
        scheduledPost: 'शेड्यूल पोस्ट',
        dashboard: 'मेरा डैशबोर्ड',
        pricing: 'कीमतें',
        support: 'सहायता',
        about: 'जानकारी',
        developer: 'डेवलपर',
        topUp: 'टॉप अप',
        chooseLanguage: 'भाषा चुनें'
    }
};


function normalizeLanguage(language) {
    return Object.prototype.hasOwnProperty.call(translations, language) ? language : 'en';
}


function t(language, key) {
    const normalized = normalizeLanguage(language);
    return translations[normalized][key] || translations.en[key] || key;
}


module.exports = {
    translations,
    normalizeLanguage,
    t
};
