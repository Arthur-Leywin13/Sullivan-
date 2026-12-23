module.exports = {
    costs: {
        collage: 20,
        slideshow: 20,
        scheduledPost: 30
    },
    plans: {
        FREE: {
            initialJetons: 60,
            scheduling: false,
            multiChannel: false,
            collage: true,
            slideshow: true
        },
        PRO: {
            initialJetons: null,
            scheduling: false,
            multiChannel: false,
            collage: true,
            slideshow: true,
            maxChannels: 5
        },
        BUSINESS: {
            initialJetons: null,
            scheduling: true,
            multiChannel: true,
            collage: true,
            slideshow: true,
            maxChannels: null
        }
    }
};

