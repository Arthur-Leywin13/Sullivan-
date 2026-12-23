// Baseline marker for databases whose initial schema is managed by Sequelize sync().
// Future schema changes must be implemented as explicit migrations.
module.exports = {
    async up() {
        // Intentionally empty: existing tables are created by the current model sync.
    }
};
