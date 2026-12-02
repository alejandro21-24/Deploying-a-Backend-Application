
require('dotenv').config();

const { Sequelize, DataTypes } = require('sequelize');
const path = require('path');

// Initialize database connection
const db = new Sequelize({
    dialect: 'sqlite',
    storage: path.join(__dirname, process.env.DB_NAME || 'tasks.db'),
    logging: false
});

// User Model
const User = db.define('User', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    name: {
        type: DataTypes.STRING,
        allowNull: false
    },
    email: {
        type: DataTypes.STRING,
        allowNull: false,
        unique: true
    },
    password: {
        type: DataTypes.STRING,
        allowNull: false
    }
});

// Task Model
const Task = db.define('Task', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    title: {
        type: DataTypes.STRING,
        allowNull: false
    },
    description: {
        type: DataTypes.TEXT,
        allowNull: true
    },
    completed: {
        type: DataTypes.BOOLEAN,
        defaultValue: false
    },
    priority: {
        type: DataTypes.STRING,
        defaultValue: 'medium'
    }
});

// Define Relationships
User.hasMany(Task, { foreignKey: 'userId' });
Task.belongsTo(User, { foreignKey: 'userId' });

// Initialize database
async function initializeDatabase() {
    try {
        await db.authenticate();
        console.log('Database connection established successfully.');

        await db.sync({ force: false });
        console.log('Database synchronized successfully.');

    } catch (error) {
        console.error('Unable to connect to database:', error);
        process.exitCode = 1;
    } finally {
        await db.close();
    }
}

if (require.main === module) {
    initializeDatabase();
}

module.exports = {
    db,
    User,
    Task
};
