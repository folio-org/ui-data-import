import React, { act } from 'react';
import { BrowserRouter as Router } from 'react-router-dom';
import { noop } from 'lodash';
import {
  screen,
  waitFor,
} from '@folio/jest-config-stripes/testing-library/react';
import userEvent from '@folio/jest-config-stripes/testing-library/user-event';
import { runAxeTest } from '@folio/stripes-testing';

import {
  renderWithIntl,
  translationsProperties,
} from '../../../test/jest/helpers';
import '../../../test/jest/__mock__';

import {
  MARCFieldProtection,
  DISABLED_FOR_PROTECTING_FIELDS,
  DISABLED_FOR_SUBFIELD_AND_INDICATORS_FIELDS,
} from './MARCFieldProtection';

const resources = {
  values: { records: [{
    id: '2d706874-8a10-4d3e-a190-33c301d157e3',
    field: '001',
    indicator1: '',
    indicator2: '',
    subfield: '',
    data: '*',
    source: 'SYSTEM',
    override: false,
    metadata: {
      createdDate: '2020-08-13T14:44:00.000+00:00',
      createdByUserId: '00000000-0000-0000-0000-000000000000',
      createdByUsername: 'System',
      updatedDate: '2020-08-13T14:44:00.000+00:00',
      updatedByUserId: '00000000-0000-0000-0000-000000000000',
      updatedByUsername: 'System',
    },
  }, {
    id: '82d0b904-f8b0-4cc2-b238-7d8cddef7b7e',
    field: '999',
    indicator1: 'f',
    indicator2: 'f',
    subfield: '*',
    data: '*',
    source: 'SYSTEM',
    override: false,
    metadata: {
      createdDate: '2020-08-13T14:44:00.000+00:00',
      createdByUserId: '00000000-0000-0000-0000-000000000000',
      createdByUsername: 'System',
      updatedDate: '2020-08-13T14:44:00.000+00:00',
      updatedByUserId: '00000000-0000-0000-0000-000000000000',
      updatedByUsername: 'System',
    },
  }, {
    id: '82d0b904-f8b0-4cc2-b238-7d8cddef7b7e',
    field: '*',
    indicator1: '/',
    indicator2: '/',
    subfield: '*',
    data: '',
    source: 'SYSTEM',
    override: false,
    metadata: {
      createdDate: '2020-08-13T14:44:00.000+00:00',
      createdByUserId: '00000000-0000-0000-0000-000000000000',
      createdByUsername: 'System',
      updatedDate: '2020-08-13T14:44:00.000+00:00',
      updatedByUserId: '00000000-0000-0000-0000-000000000000',
      updatedByUsername: 'System',
    },
  },
  ] },
};
const stripesCustomProps = {
  okapi: {
    tenant: 'diku',
    url: 'https://folio-testing-okapi.dev.folio.org',
  },
  logger: { log: noop },
  hasPerm: noop,
  connect: Component => props => (
    <Component
      {...props}
      mutator={{ tenant: { replace: () => {} } }}
      resources={resources}
    />
  ),
};

const click = element => act(async () => userEvent.click(element));

const setValue = (element, value) => act(async () => {
  await userEvent.clear(element);

  if (value) {
    await userEvent.type(element, value);
  }
});

const renderMarcFieldProtection = () => {
  const component = () => (
    <Router>
      <MARCFieldProtection stripes={stripesCustomProps} />
    </Router>
  );

  return renderWithIntl(component(), translationsProperties);
};

describe('MARCFieldProtection component', () => {
  // the shared createRange mock lacks the methods userEvent relies on
  beforeAll(() => {
    document.createRange = () => new Range();
  });

  it('should be rendered with no axe errors', async () => {
    const { container } = renderMarcFieldProtection();

    await act(async () => {
      await runAxeTest({ rootNode: container });
    });
  });

  it('should be rendered', () => {
    const { getByText } = renderMarcFieldProtection();

    expect(getByText('The following MARC fields are protected from updates when new copies of MARC records are imported')).toBeDefined();
  });

  it('display protected by the system fields', () => {
    const { getByText } = renderMarcFieldProtection();

    expect(getByText('001')).toBeDefined();
    expect(getByText('999')).toBeDefined();
  });

  describe('validation', () => {
    describe('when field value is empty', () => {
      it('validation error should appear', async () => {
        const {
          getByText,
          findByText,
          getByPlaceholderText,
        } = renderMarcFieldProtection();

        await click(getByText('New'));

        const field = getByPlaceholderText('field');

        await setValue(field, '');

        await click(screen.getByText('Save'));

        expect(await findByText('Please fill this in to continue')).toBeDefined();
      });
    });

    describe('when field value is one of: Leader, LDR, 001, 002, 003, 004, 005, 009', () => {
      DISABLED_FOR_PROTECTING_FIELDS.forEach(protectedField => {
        it('should disallow to protect it', async () => {
          const {
            getByText,
            getByPlaceholderText,
          } = renderMarcFieldProtection();

          await click(getByText('New'));

          const field = getByPlaceholderText('field');

          await setValue(field, protectedField);

          await click(screen.getByText('Save'));

          expect(await screen.findByText('Please enter * or other numeric value')).toBeDefined();
        });
      });
    });

    describe('when field value is one of: 006, 007, 008', () => {
      DISABLED_FOR_SUBFIELD_AND_INDICATORS_FIELDS.forEach(protectedField => {
        it('disallow asterisk to be entered into data field', async () => {
          const {
            getByText,
            findByText,
            getByPlaceholderText,
          } = renderMarcFieldProtection();

          await click(getByText('New'));

          const field = getByPlaceholderText('field');
          const data = getByPlaceholderText('data');

          await setValue(field, protectedField);
          await setValue(data, '*');

          await click(screen.getByText('Save'));

          expect(await findByText('Please enter other value')).toBeDefined();
        });

        it('indicators and subfield fields should be greyed out', async () => {
          const {
            getByText,
            getByPlaceholderText,
          } = renderMarcFieldProtection();

          await click(getByText('New'));

          const field = getByPlaceholderText('field');
          const indicator1 = getByPlaceholderText('indicator1');
          const indicator2 = getByPlaceholderText('indicator2');
          const subfield = getByPlaceholderText('subfield');

          await setValue(field, protectedField);

          expect(indicator1).toBeDisabled();
          expect(indicator2).toBeDisabled();
          expect(subfield).toBeDisabled();
        });
      });
    });

    describe('when field value is from 010 through 998', () => {
      it('should require single characters in Ind 1, Ind 2, Subfield fields', async () => {
        const {
          getByText,
          getAllByText,
          getByPlaceholderText,
        } = renderMarcFieldProtection();

        await click(getByText('New'));

        const field = getByPlaceholderText('field');
        const indicator1 = getByPlaceholderText('indicator1');
        const indicator2 = getByPlaceholderText('indicator2');
        const subfield = getByPlaceholderText('subfield');

        await setValue(field, '010');
        await setValue(indicator1, '');
        await setValue(indicator2, '');
        await setValue(subfield, '');

        await click(screen.getByText('Save'));

        await waitFor(() => expect(getAllByText('Please enter * or alphanumeric value').length).toEqual(3));
      });
    });

    describe('when field value is 999', () => {
      it('should disallow value "f" to be entered to indicators', async () => {
        const {
          getByText,
          getAllByText,
          getByPlaceholderText,
        } = renderMarcFieldProtection();

        await click(getByText('New'));

        const field = getByPlaceholderText('field');
        const indicator1 = getByPlaceholderText('indicator1');
        const indicator2 = getByPlaceholderText('indicator2');

        await setValue(field, '999');
        await setValue(indicator1, 'f');
        await setValue(indicator2, 'f');

        await click(screen.getByText('Save'));

        await waitFor(() => expect(getAllByText('Please enter other value').length).toEqual(2));
      });

      it('should disallow asterisk to be entered to both indicators', async () => {
        const {
          getByText,
          getAllByText,
          getByPlaceholderText,
        } = renderMarcFieldProtection();

        await click(getByText('New'));

        const field = getByPlaceholderText('field');
        const indicator1 = getByPlaceholderText('indicator1');
        const indicator2 = getByPlaceholderText('indicator2');

        await setValue(field, '999');
        await setValue(indicator1, '*');
        await setValue(indicator2, '*');

        await click(screen.getByText('Save'));

        await waitFor(() => expect(getAllByText('Please enter other value').length).toEqual(2));
      });

      it('should allow asterisk to be entered to one of the indicators', async () => {
        const {
          getByText,
          queryAllByText,
          getByPlaceholderText,
        } = renderMarcFieldProtection();

        await click(getByText('New'));

        const field = getByPlaceholderText('field');
        const indicator1 = getByPlaceholderText('indicator1');
        const indicator2 = getByPlaceholderText('indicator2');

        await setValue(field, '999');
        await setValue(indicator1, 'a');
        await setValue(indicator2, '*');

        expect(queryAllByText('Please enter other value').length).toEqual(0);
      });
    });
  });
});
