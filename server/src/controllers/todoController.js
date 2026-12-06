import { Todo } from '../models/index.js';

const todoFields = ['title', 'priority', 'dueDate', 'done'];

function pickFields(source) {
  const body = source ?? {};
  return Object.fromEntries(todoFields
    .filter((field) => Object.hasOwn(body, field))
    .map((field) => [field, body[field]]));
}

export async function getTodos(req, res, next) {
  try {
    const todos = await Todo.find({ user: req.user._id }).sort({ createdAt: -1 });
    return res.status(200).json(todos);
  } catch (error) {
    return next(error);
  }
}

export async function createTodo(req, res, next) {
  try {
    const todo = await Todo.create({ ...pickFields(req.body), user: req.user._id });
    return res.status(201).json(todo);
  } catch (error) {
    return next(error);
  }
}

export async function updateTodo(req, res, next) {
  try {
    const data = pickFields(req.body);
    if (Object.keys(data).length === 0) {
      return res.status(400).json({ message: 'At least one todo field is required' });
    }

    const todo = await Todo.findOneAndUpdate(
      { _id: req.params.id, user: req.user._id },
      { $set: data },
      { new: true, runValidators: true }
    );
    if (!todo) {
      return res.status(404).json({ message: 'Todo not found' });
    }
    return res.status(200).json(todo);
  } catch (error) {
    return next(error);
  }
}

export async function deleteTodo(req, res, next) {
  try {
    const todo = await Todo.findOneAndDelete({ _id: req.params.id, user: req.user._id });
    if (!todo) {
      return res.status(404).json({ message: 'Todo not found' });
    }
    return res.status(200).json({ message: 'Todo deleted' });
  } catch (error) {
    return next(error);
  }
}
