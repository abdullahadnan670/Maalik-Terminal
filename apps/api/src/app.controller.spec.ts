import { AppController } from './app.controller';

describe('AppController', () => {
  it('returns API status', () => {
    expect(new AppController().getRoot()).toEqual({
      name: 'Maalik Terminal API',
      status: 'ok',
    });
  });
});
