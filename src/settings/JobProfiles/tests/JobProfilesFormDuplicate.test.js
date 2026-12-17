import React from 'react';
import {
  fireEvent,
  waitFor,
} from '@folio/jest-config-stripes/testing-library/react';
import { Form } from 'react-final-form';
import { Provider } from 'react-redux';
import {
  combineReducers,
  createStore,
} from 'redux';
import { BrowserRouter as Router } from 'react-router-dom';

import '../../../../test/jest/__mock__';
import {
  renderWithIntl,
  translationsProperties,
} from '../../../../test/jest/helpers';
import { reducer } from '../../../redux';
import {
  LAYER_TYPES,
  PROFILE_TYPES,
  STATE_MANAGEMENT,
} from '../../../utils';
import { JobProfilesFormComponent } from '../JobProfilesForm';

jest.mock('@folio/stripes/components', () => ({
  ...jest.requireActual('@folio/stripes/components'),
  ConfirmationModal: jest.fn(({
    open,
    onConfirm,
  }) => (open ? (
    <button
      type="button"
      onClick={onConfirm}
    >
      Confirm
    </button>
  ) : null)),
}));

global.fetch = jest.fn();

const { MATCH_PROFILE, ACTION_PROFILE } = PROFILE_TYPES;

let wrapperCounter = 0;
const wrapper = (profileId, contentType, reactTo, childSnapshotWrappers = []) => ({
  id: `wrapper-${wrapperCounter++}`,
  profileId,
  profileWrapperId: `profile-wrapper-${wrapperCounter}`,
  contentType,
  reactTo,
  order: 0,
  content: {
    id: profileId,
    name: `${contentType}-${profileId}`,
  },
  childSnapshotWrappers,
});

const createBranch = () => wrapper('match-3', MATCH_PROFILE, 'MATCH', [
  wrapper('action-1', ACTION_PROFILE, 'MATCH'),
  wrapper('action-2', ACTION_PROFILE, 'MATCH'),
]);

const createTree = () => [wrapper('match-1', MATCH_PROFILE, undefined, [
  wrapper('match-2', MATCH_PROFILE, 'MATCH', [createBranch()]),
  wrapper('match-2', MATCH_PROFILE, 'NON_MATCH', [
    wrapper('match-1', MATCH_PROFILE, 'MATCH', [createBranch()]),
  ]),
])];

// the backend does not guarantee the order of children that have the same "order"
const createTreeWithNonMatchFirst = () => {
  const [root] = createTree();

  root.childSnapshotWrappers.reverse();

  return [root];
};

const toKeys = relations => relations.map(({ masterProfileId, detailProfileId, reactTo }) => (
  `${masterProfileId}>${detailProfileId}:${reactTo}`
));

// mirrors mod-di-converter-storage "wrapAssociationProfiles": relations are processed in order
// and a master takes the most recently created wrapper of its profile
const buildTreeLikeBackend = relations => {
  const latestWrapperByProfile = {};
  const profileByWrapper = {};
  const childrenByWrapper = {};
  const rootChildren = [];
  let counter = 0;

  relations.forEach(({ masterProfileId, detailProfileId, reactTo }) => {
    let masterWrapper = null;

    if (masterProfileId) {
      masterWrapper = latestWrapperByProfile[masterProfileId];

      if (!masterWrapper) {
        masterWrapper = `w${counter++}`;
        latestWrapperByProfile[masterProfileId] = masterWrapper;
        profileByWrapper[masterWrapper] = masterProfileId;
      }
    }

    const detailWrapper = `w${counter++}`;
    const entry = {
      id: detailWrapper,
      reactTo,
    };

    latestWrapperByProfile[detailProfileId] = detailWrapper;
    profileByWrapper[detailWrapper] = detailProfileId;

    if (masterWrapper) {
      childrenByWrapper[masterWrapper] = [...(childrenByWrapper[masterWrapper] || []), entry];
    } else {
      rootChildren.push(entry);
    }
  });

  const print = ({ id, reactTo }) => {
    const children = (childrenByWrapper[id] || []).map(print).sort();

    return `${profileByWrapper[id]}${reactTo ? `[${reactTo}]` : ''}${children.length ? `(${children.join(',')})` : ''}`;
  };

  return rootChildren.map(print).sort();
};

const printTree = lines => lines.map(({ profileId, reactTo, contentType, childSnapshotWrappers }) => {
  const children = contentType === ACTION_PROFILE ? [] : printTree(childSnapshotWrappers);

  return `${profileId}${reactTo ? `[${reactTo}]` : ''}${children.length ? `(${children.join(',')})` : ''}`;
}).sort();

const renderDuplicateForm = tree => {
  const store = createStore(combineReducers({ [STATE_MANAGEMENT.REDUCER]: reducer }));
  const resources = { profileSnapshots: { records: [{ childSnapshotWrappers: tree }] } };
  const mutator = { profileSnapshots: { GET: jest.fn().mockResolvedValue([]) } };
  const formRef = {};

  const result = renderWithIntl(
    <Provider store={store}>
      <Router>
        <Form
          onSubmit={jest.fn()}
          initialValues={{
            profile: {
              name: 'test',
              dataType: 'MARC',
            },
            addedRelations: [],
            deletedRelations: [],
          }}
        >
          {({ form }) => {
            formRef.current = form;

            return (
              <JobProfilesFormComponent
                pristine={false}
                submitting={false}
                initialValues={{ profile: { name: 'test' } }}
                handleSubmit={jest.fn()}
                form={form}
                onCancel={jest.fn()}
                stripes={{ okapi: { url: '', tenant: '', token: '' } }}
                parentResources={{}}
                transitionToParams={jest.fn()}
                baseUrl="base-url"
                layerType={LAYER_TYPES.DUPLICATE}
                mutator={mutator}
                resources={resources}
              />
            );
          }}
        </Form>
      </Router>
    </Provider>,
    translationsProperties,
  );

  return {
    ...result,
    getRelations: () => formRef.current.getState().values.addedRelations,
  };
};

describe('JobProfilesForm in duplicate mode', () => {
  it('should remove the relation of the unlinked occurrence when the same profile is used twice', async () => {
    const {
      container,
      findByText,
      getRelations,
    } = renderDuplicateForm(createTree());

    await waitFor(() => expect(getRelations()).toHaveLength(10));

    // last unlink button is "action-2" under the second "match-3"
    const unlinkButtons = container.querySelectorAll('button[data-test-profile-unlink]');

    fireEvent.click(unlinkButtons[unlinkButtons.length - 1]);
    fireEvent.click(await findByText('Confirm'));

    await waitFor(() => expect(getRelations()).toHaveLength(9));

    expect(toKeys(getRelations())).toEqual([
      'null>match-1:undefined',
      'match-1>match-2:MATCH',
      'match-2>match-3:MATCH',
      'match-3>action-1:MATCH',
      'match-3>action-2:MATCH',
      'match-1>match-2:NON_MATCH',
      'match-2>match-1:MATCH',
      'match-1>match-3:MATCH',
      'match-3>action-1:MATCH',
    ]);
    expect(JSON.stringify(getRelations())).not.toContain('wrapper-');
  });

  it('should keep the original structure when children come from the backend in any order', async () => {
    const tree = createTreeWithNonMatchFirst();
    const expectedStructure = printTree(tree);
    const { getRelations } = renderDuplicateForm(tree);

    await waitFor(() => expect(getRelations()).toHaveLength(10));

    expect(buildTreeLikeBackend(getRelations())).toEqual(expectedStructure);
  });

  it('should keep the remaining structure after unlinking when non-match branch is listed first', async () => {
    const tree = createTreeWithNonMatchFirst();
    const {
      container,
      findByText,
      getRelations,
    } = renderDuplicateForm(tree);

    await waitFor(() => expect(getRelations()).toHaveLength(10));

    // last unlink button is "action-2" in the second section, which is the non-match branch
    const unlinkButtons = container.querySelectorAll('button[data-test-profile-unlink]');

    fireEvent.click(unlinkButtons[unlinkButtons.length - 1]);
    fireEvent.click(await findByText('Confirm'));

    await waitFor(() => expect(getRelations()).toHaveLength(9));

    const [root] = createTreeWithNonMatchFirst();
    const nonMatchBranch = root.childSnapshotWrappers.find(({ reactTo }) => reactTo === 'NON_MATCH');
    const nestedMatch = nonMatchBranch.childSnapshotWrappers[0].childSnapshotWrappers[0];

    nestedMatch.childSnapshotWrappers.pop();

    expect(buildTreeLikeBackend(getRelations())).toEqual(printTree([root]));
  });
});
