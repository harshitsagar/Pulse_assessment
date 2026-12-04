import { User } from './User';

export const seedDatabase = async () => {
  try {
    // Seed default caller (+910000000001)
    let caller = await User.findOne({ phone: '+910000000001' });
    if (!caller) {
      caller = await User.create({
        phone: '+910000000001',
        name: 'Default Caller',
        balance: 0,
        role: 'CALLER'
      });
      console.log('Seeded caller: +910000000001 with balance ₹0');
    }

    // Seed default listener (Asha)
    let listener = await User.findOne({ name: 'Asha', role: 'LISTENER' });
    if (!listener) {
      listener = await User.create({
        phone: '+910000000002',
        name: 'Asha',
        balance: 0,
        role: 'LISTENER'
      });
      console.log('Seeded listener: Asha (ID: %s)', listener._id);
    }
  } catch (error) {
    console.error('Error seeding database:', error);
  }
};
