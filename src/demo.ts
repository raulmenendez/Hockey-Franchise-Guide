import type { Franchise, Player, Position, Level } from './types';
import { newId } from './storage';
import { defaultTeams } from './league';

// Fictional sample team so the app can be explored without entering data.
const p = (name: string, pos: Position, age: number, ovr: number, salary: number, years: number, extra: Partial<Player> = {}): Player => ({
  id: newId(), name, primaryPosition: pos, secondaryPositions: [], age, overall: ovr, potential: 'B', shoots: 'L',
  level: 'NHL' as Level, contract: { salary, yearsLeft: years, status: 'Firmado' }, ratings: {}, ...extra,
});

export function demoFranchise(): Franchise {
  const now = new Date().toISOString();
  const players: Player[] = [
    p('Álex Ruiz', 'C', 27, 90, 12.5, 5, { potential: 'A' }), p('Bruno Soto', 'C', 30, 85, 7, 3), p('Carlos Díaz', 'C', 32, 80, 3.5, 2), p('Diego Vega', 'C', 28, 77, 1.2, 1),
    p('Emilio Mora', 'LW', 26, 86, 7.5, 4), p('Fran Gil', 'LW', 29, 82, 5, 2), p('Gabriel Paz', 'LW', 33, 79, 2.5, 1), p('Héctor Rey', 'LW', 24, 76, 0.9, 2),
    p('Iván Luna', 'RW', 25, 89, 10.5, 6, { shoots: 'R', potential: 'A' }), p('Saúl Torres', 'RW', 31, 81, 4, 1, { shoots: 'R', secondaryPositions: ['C'] }), p('Kike Ortiz', 'RW', 27, 78, 2, 2, { shoots: 'R' }), p('Luis Ríos', 'RW', 34, 75, 1, 1),
    p('Mario León', 'LD', 28, 87, 8.5, 5), p('Nico Cruz', 'LD', 31, 82, 4.5, 2), p('Óscar Rojas', 'LD', 24, 77, 1.1, 2),
    p('Pablo Mena', 'RD', 30, 79, 3, 1, { shoots: 'R' }), p('Quique Sanz', 'RD', 26, 76, 1.5, 3, { shoots: 'R' }), p('Tomás Blanco', 'RD', 35, 74, 1, 1, { shoots: 'R' }),
    p('Ulises Prieto', 'G', 29, 86, 6.5, 4), p('Rafa Mota', 'G', 33, 79, 1.8, 1),
    p('Javi Cano', 'C', 20, 74, 0.95, 3, { level: 'AHL', potential: 'A', contract: { salary: 0.95, yearsLeft: 3, status: 'Entrada (ELC)' } }),
    p('Raúl Vidal', 'RD', 19, 72, 0.95, 3, { level: 'Prospecto', potential: 'A', shoots: 'R', contract: { salary: 0.95, yearsLeft: 3, status: 'Entrada (ELC)' } }),
    // free agents
    p('Marco Serrano', 'RD', 32, 81, 0, 0, { team: 'FA', shoots: 'R', contract: { salary: 4, yearsLeft: 0, status: 'Agente libre' } }),
    p('Jorge Alba', 'LW', 34, 79, 0, 0, { team: 'FA', contract: { salary: 1.5, yearsLeft: 0, status: 'Agente libre' } }),
    p('Hugo Navas', 'G', 30, 80, 0, 0, { team: 'FA', contract: { salary: 1.2, yearsLeft: 0, status: 'Agente libre' } }),
    // other teams
    p('Leo Campos', 'RD', 26, 88, 9, 4, { team: 'Boston Bruins', shoots: 'R' }), p('Iker Marín', 'C', 23, 84, 0.95, 1, { team: 'Boston Bruins', potential: 'A' }),
    p('Dani Ferrer', 'G', 28, 88, 8, 3, { team: 'Tampa Bay Lightning' }), p('Sergio Roca', 'LW', 29, 85, 6.5, 2, { team: 'New York Rangers' }),
  ];
  return { id: newId(), name: 'Partida de ejemplo', team: 'Toronto Maple Leafs', teams: defaultTeams(), myTeamId: 'tor', currentDate: '2026-12-12', season: 2026, budget: 104, strategy: 'balanced', players, createdAt: now, updatedAt: now };
}
