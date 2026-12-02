
require('dotenv').config();

const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cors = require('cors');
const { db, User, Task } = require('./database/setup');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json());
app.use(cors());

// JWT Authentication Middleware
function requireAuth(req, res, next) {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({
            error: 'Access denied. No token provided.'
        });
    }

    const token = authHeader.substring(7);

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        req.user = decoded;
        next();
    } catch (error) {
        if (error.name === 'TokenExpiredError') {
            return res.status(401).json({
                error: 'Token expired. Please log in again.'
            });
        } else if (error.name === 'JsonWebTokenError') {
            return res.status(401).json({
                error: 'Invalid token. Please log in again.'
            });
        } else {
            return res.status(401).json({
                error: 'Token verification failed.'
            });
        }
    }
}

// Health check endpoint
app.get('/health', (req, res) => {
    res.json({
        status: 'OK',
        message: 'Task API is running',
        environment: process.env.NODE_ENV,
        timestamp: new Date().toISOString()
    });
});

// Root endpoint
app.get('/', (req, res) => {
    res.json({
        message: 'Welcome to Task Management API',
        version: '1.0.0',
        endpoints: {
            health: '/health',
            register: 'POST /api/register',
            login: 'POST /api/login',
            tasks: 'GET /api/tasks (requires auth)',
            createTask: 'POST /api/tasks (requires auth)',
            updateTask: 'PUT /api/tasks/:id (requires auth)',
            deleteTask: 'DELETE /api/tasks/:id (requires auth)'
        }
    });
});

// AUTHENTICATION ROUTES

// Register new user
app.post('/api/register', async (req, res) => {
    try {
        const { name, email, password } = req.body;

        if (!name || !email || !password) {
            return res.status(400).json({
                error: 'Name, email, and password are required'
            });
        }

        const existingUser = await User.findOne({
            where: { email }
        });

        if (existingUser) {
            return res.status(400).json({
                error: 'User with this email already exists'
            });
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        const newUser = await User.create({
            name,
            email,
            password: hashedPassword
        });

        res.status(201).json({
            message: 'User registered successfully',
            user: {
                id: newUser.id,
                name: newUser.name,
                email: newUser.email
            }
        });

    } catch (error) {
        console.error('Error registering user:', error);
        res.status(500).json({
            error: 'Failed to register user'
        });
    }
});

// User login
app.post('/api/login', async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                error: 'Email and password are required'
            });
        }

        const user = await User.findOne({
            where: { email }
        });

        if (!user) {
            return res.status(401).json({
                error: 'Invalid email or password'
            });
        }

        const isValidPassword = await bcrypt.compare(
            password,
            user.password
        );

        if (!isValidPassword) {
            return res.status(401).json({
                error: 'Invalid email or password'
            });
        }

        const token = jwt.sign(
            {
                id: user.id,
                name: user.name,
                email: user.email
            },
            process.env.JWT_SECRET,
            {
                expiresIn: process.env.JWT_EXPIRES_IN || '24h'
            }
        );

        res.json({
            message: 'Login successful',
            token: token,
            user: {
                id: user.id,
                name: user.name,
                email: user.email
            }
        });

    } catch (error) {
        console.error('Error logging in user:', error);
        res.status(500).json({
            error: 'Failed to login'
        });
    }
});

// TASK ROUTES

// Get all tasks
app.get('/api/tasks', requireAuth, async (req, res) => {
    try {
        const tasks = await Task.findAll({
            where: { userId: req.user.id },
            order: [['createdAt', 'DESC']]
        });

        res.json({
            message: 'Tasks retrieved successfully',
            tasks: tasks,
            total: tasks.length
        });

    } catch (error) {
        console.error('Error fetching tasks:', error);
        res.status(500).json({
            error: 'Failed to fetch tasks'
        });
    }
});

// Get single task
app.get('/api/tasks/:id', requireAuth, async (req, res) => {
    try {
        const task = await Task.findOne({
            where: {
                id: req.params.id,
                userId: req.user.id
            }
        });

        if (!task) {
            return res.status(404).json({
                error: 'Task not found'
            });
        }

        res.json(task);

    } catch (error) {
        console.error('Error fetching task:', error);
        res.status(500).json({
            error: 'Failed to fetch task'
        });
    }
});

// Create new task
app.post('/api/tasks', requireAuth, async (req, res) => {
    try {
        const {
            title,
            description,
            priority = 'medium'
        } = req.body;

        if (!title) {
            return res.status(400).json({
                error: 'Title is required'
            });
        }

        const newTask = await Task.create({
            title,
            description,
            priority,
            userId: req.user.id,
            completed: false
        });

        res.status(201).json({
            message: 'Task created successfully',
            task: newTask
        });

    } catch (error) {
        console.error('Error creating task:', error);
        res.status(500).json({
            error: 'Failed to create task'
        });
    }
});

// Update task
app.put('/api/tasks/:id', requireAuth, async (req, res) => {
    try {
        const {
            title,
            description,
            completed,
            priority
        } = req.body;

        const task = await Task.findOne({
            where: {
                id: req.params.id,
                userId: req.user.id
            }
        });

        if (!task) {
            return res.status(404).json({
                error: 'Task not found'
            });
        }

        await task.update({
            title: title || task.title,
            description: description !== undefined
                ? description
                : task.description,
            completed: completed !== undefined
                ? completed
                : task.completed,
            priority: priority || task.priority
        });

        res.json({
            message: 'Task updated successfully',
            task: task
        });

    } catch (error) {
        console.error('Error updating task:', error);
        res.status(500).json({
            error: 'Failed to update task'
        });
    }
});

// Delete task
app.delete('/api/tasks/:id', requireAuth, async (req, res) => {
    try {
        const task = await Task.findOne({
            where: {
                id: req.params.id,
                userId: req.user.id
            }
        });

        if (!task) {
            return res.status(404).json({
                error: 'Task not found'
            });
        }

        await task.destroy();

        res.json({
            message: 'Task deleted successfully'
        });

    } catch (error) {
        console.error('Error deleting task:', error);
        res.status(500).json({
            error: 'Failed to delete task'
        });
    }
});
// API information endpoint
app.get('/api/info', (req, res) => {
    res.json({
        name: 'Task Management API',
        version: '1.1.0',
        status: 'Online',
        environment: process.env.NODE_ENV,
        deployment: 'Render',
        message: 'Automatic deployment successful'
    });
});
// Error handling middleware
app.use((err, req, res, next) => {
    console.error('Unhandled error:', err);

    res.status(500).json({
        error: 'Internal server error',
        message: process.env.NODE_ENV === 'development'
            ? err.message
            : 'Something went wrong'
    });
});

// 404 handler
app.use((req, res) => {
    res.status(404).json({
        error: 'Endpoint not found',
        message: `${req.method} ${req.path} is not a valid endpoint`
    });
});

// Initialize database and start server
async function startServer() {
    try {
        if (!process.env.JWT_SECRET) {
            throw new Error('JWT_SECRET is required');
        }

        await db.authenticate();
        console.log('Connection to database established successfully.');

        await db.sync();
        console.log('Database synchronized successfully.');

        app.listen(PORT, '0.0.0.0', () => {
            console.log(`Server running on port ${PORT}`);
            console.log(`Environment: ${process.env.NODE_ENV}`);
            console.log(`Health check: /health`);
        });

    } catch (error) {
        console.error('Unable to start server:', error);
        process.exit(1);
    }
}

startServer();
