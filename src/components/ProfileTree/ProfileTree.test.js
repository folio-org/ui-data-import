import React, { act } from 'react';
import {
  fireEvent,
  waitFor,
} from '@folio/jest-config-stripes/testing-library/react';
import { combineReducers, createStore } from 'redux';
import { Provider } from 'react-redux';
import { noop } from 'lodash';
import { runAxeTest } from '@folio/stripes-testing';

import '../../../test/jest/__mock__';

import { Pluggable } from '@folio/stripes/core';

import {
  renderWithIntl,
  renderWithRedux,
  translationsProperties,
} from '../../../test/jest/helpers';

import {
  STATE_MANAGEMENT,
  DEFAULT_DELETE_MARC_AUTH_ACTION_ID,
  RELATION_SOURCE,
} from '../../utils';
import { reducer } from '../../redux';
import { ProfileTree } from './ProfileTree';

jest.mock('@folio/stripes/components', () => ({
  ...jest.requireActual('@folio/stripes/components'),
  ConfirmationModal: jest.fn(({
    open,
    onCancel,
    onConfirm,
  }) => (open ? (
    <div>
      <span>Confirmation modal</span>
      <button
        type="button"
        onClick={onCancel}
      >
        Cancel
      </button>
      <button
        type="button"
        id="confirmButton"
        onClick={onConfirm}
      >
        Confirm
      </button>
    </div>
  ) : null)),
}));

global.fetch = jest.fn();

const profileTreeProps = ({
  allowUnlink,
  allowDelete,
}) => {
  return {
    setData: noop,
    linkingRules: {
      allowUnlink,
      allowDelete,
      profilesAllowed: ['matchProfiles', 'actionProfiles'],
      childrenAllowed: ['actionProfiles', 'matchProfiles'],
      columnsAllowed: {
        matchProfiles: [
          'name',
          'match',
        ],
        actionProfiles: [
          'name',
          'action',
        ],
      },
    },
    contentData: [{
      hasLoaded: true,
      records: [{
        id: 'testId',
        profileId: 'testProfileId',
        contentType: 'matchProfile',
        content: {
          id: 'testId',
          name: 'testName',
          description: 'testDescription1',
          tags: { tagList: ['testTag'] },
          match: 'testMatch',
        },
        description: 'testDescription2',
      }],
      contentType: 'matchProfile',
      content: {
        id: 'testId',
        name: 'testName',
      },
      childSnapshotWrappers: [{
        reactTo: 'MATCH',
        contentType: 'matchProfile',
        content: {
          id: 'testId',
          name: 'testName',
        },
        childSnapshotWrappers: [],
      }, {
        reactTo: 'NON_MATCH',
        contentType: 'matchProfile',
        content: {
          id: 'testId',
          name: 'testName',
        },
        childSnapshotWrappers: [],
      }],
    }],
    okapi: {
      tenant: 'test-tenant',
      token: 'test-token',
      url: 'test-url',
    },
    resources: {
      jobProfile: {
        hasLoaded: true,
        records: [{
          name: 'testName',
          id: 'jobProfileId',
          dataType: 'EDIFACT',
          metadata: {
            createdByUserId: 'testUserId',
            updateByUserId: 'testUserId',
          },
          description: 'testDescription',
        }],
      },
    },
  };
};

const renderProfileTree = ({
  linkingRules,
  contentData,
  setData,
  okapi,
  resources,
  initialReduxState,
}) => {
  const component = (
    <ProfileTree
      linkingRules={linkingRules}
      contentData={contentData}
      okapi={okapi}
      resources={resources}
      setData={setData}
      parentId="test parentId"
      profileWrapperId="test profileWrapperId"
    />
  );

  return renderWithIntl(renderWithRedux(component, initialReduxState), translationsProperties);
};

describe('ProfileTree component', () => {
  afterEach(() => {
    Pluggable.mockClear();
    global.fetch.mockClear();
  });

  afterAll(() => {
    delete global.fetch;
  });

  it('should be rendered with no axe errors', async () => {
    const { container } = renderProfileTree(profileTreeProps({
      allowUnlink: false,
      allowDelete: true,
    }));

    await runAxeTest({ rootNode: container });
  }, 10000);

  describe('when clicking on delete button', () => {
    it('modal window should be closed', async () => {
      const {
        container,
        findByText,
      } = renderProfileTree(profileTreeProps({
        allowUnlink: false,
        allowDelete: true,
      }));
      const onDeleteButton = container.querySelector('button[data-test-profile-delete="true"]');

      fireEvent.click(onDeleteButton);

      const deleteButtonModal = await findByText('Confirm');

      fireEvent.click(deleteButtonModal);

      await waitFor(() => expect(deleteButtonModal).not.toBeVisible());
    });
  });

  it('should not render ProfileLinker when default delete action is linked', () => {
    const initialReduxState = {
      [STATE_MANAGEMENT.REDUCER]: {
        profileTreeData: [{
          id: DEFAULT_DELETE_MARC_AUTH_ACTION_ID,
          content: {
            id: DEFAULT_DELETE_MARC_AUTH_ACTION_ID,
          },
          childSnapshotWrappers: [],
        }],
      },
    };

    const { container } = renderProfileTree({
      ...profileTreeProps({
        allowUnlink: true,
        allowDelete: true,
      }),
      initialReduxState,
    });

    expect(container.querySelector('#type-selector-dropdown-linker-root')).not.toBeInTheDocument();
  });

  it('should only unlink the selected occurrence of a shared action profile', async () => {
    const matchAction = {
      id: 'action-id',
      profileId: 'action-id',
      contentType: 'ACTION_PROFILE',
      reactTo: 'MATCH',
      content: {
        id: 'action-id',
        name: 'Shared action',
      },
      childSnapshotWrappers: [],
    };
    const nonMatchAction = {
      ...matchAction,
      reactTo: 'NON_MATCH',
    };
    const matchProfile = {
      id: 'match-id',
      profileId: 'match-id',
      contentType: 'MATCH_PROFILE',
      content: {
        id: 'match-id',
        name: 'Parent match',
      },
      childSnapshotWrappers: [matchAction, nonMatchAction],
    };
    const matchRelation = {
      masterProfileId: 'match-id',
      detailProfileId: 'action-id',
      reactTo: 'MATCH',
    };
    const nonMatchRelation = {
      masterProfileId: 'match-id',
      detailProfileId: 'action-id',
      reactTo: 'NON_MATCH',
    };
    const onLink = jest.fn();
    const initialState = {
      [STATE_MANAGEMENT.REDUCER]: {
        profileTreeData: [matchProfile, matchAction, nonMatchAction],
        jobProfiles: {},
      },
    };
    const store = createStore(
      combineReducers({ [STATE_MANAGEMENT.REDUCER]: reducer }),
      initialState,
    );
    const props = profileTreeProps({
      allowUnlink: true,
      allowDelete: false,
    });
    const { container, findByText } = renderWithIntl(
      <Provider store={store}>
        <ProfileTree
          {...props}
          contentData={[matchProfile]}
          relationsToAdd={[matchRelation, nonMatchRelation]}
          onLink={onLink}
        />
      </Provider>,
      translationsProperties,
    );

    fireEvent.click(container.querySelectorAll('button[data-test-profile-unlink]')[1]);
    fireEvent.click(await findByText('Confirm'));

    await waitFor(() => {
      expect(onLink).toHaveBeenLastCalledWith([nonMatchRelation]);
    });
    expect(container.querySelectorAll('[data-test-profile-branch]')).toHaveLength(2);
    expect(store.getState()[STATE_MANAGEMENT.REDUCER].profileTreeData).toEqual([
      matchProfile,
      nonMatchAction,
    ]);
  });

  describe('when the same profile is used in several places (duplicate mode relations without wrapper ids)', () => {
    let wrapperCounter = 0;
    const wrapper = (profileId, contentType, reactTo, childSnapshotWrappers = []) => ({
      id: `wrapper-${wrapperCounter++}`,
      profileId,
      contentType,
      reactTo,
      content: {
        id: profileId,
        name: `${contentType}-${profileId}`,
      },
      childSnapshotWrappers,
    });
    const composeRelations = (masterProfileId, lines, acc = []) => {
      lines.forEach(line => {
        const { profileId, contentType, reactTo, childSnapshotWrappers } = line;

        acc.push({
          masterProfileId,
          detailProfileId: profileId,
          detailProfileType: contentType,
          ...(reactTo && { reactTo }),
          [RELATION_SOURCE]: line,
        });
        composeRelations(profileId, childSnapshotWrappers, acc);
      });

      return acc;
    };
    const flatten = lines => lines.flatMap(line => [line, ...flatten(line.childSnapshotWrappers)]);
    const toKeys = relations => relations.map(({ masterProfileId, detailProfileId, reactTo }) => (
      `${masterProfileId}>${detailProfileId}:${reactTo}`
    ));

    const renderTree = tree => {
      const onLink = jest.fn();
      const store = createStore(
        combineReducers({ [STATE_MANAGEMENT.REDUCER]: reducer }),
        {
          [STATE_MANAGEMENT.REDUCER]: {
            profileTreeData: flatten(tree),
            jobProfiles: {},
          },
        },
      );
      const props = profileTreeProps({
        allowUnlink: true,
        allowDelete: false,
      });
      const result = renderWithIntl(
        <Provider store={store}>
          <ProfileTree
            {...props}
            linkingRules={{
              ...props.linkingRules,
              childrenAllowed: ['matchProfiles'],
            }}
            contentData={tree}
            relationsToAdd={composeRelations(null, tree)}
            onLink={onLink}
          />
        </Provider>,
        translationsProperties,
      );

      return {
        ...result,
        onLink,
        store,
      };
    };
    const unlink = async ({ container, findByText }, index) => {
      fireEvent.click(container.querySelectorAll('button[data-test-profile-unlink]')[index]);
      fireEvent.click(await findByText('Confirm'));
    };

    const createRepeatedTree = () => {
      const createBranch = reactTo => wrapper('match-3', 'MATCH_PROFILE', reactTo, [
        wrapper('action-1', 'ACTION_PROFILE', 'MATCH'),
        wrapper('action-2', 'ACTION_PROFILE', 'MATCH'),
      ]);

      return [wrapper('match-1', 'MATCH_PROFILE', null, [
        wrapper('match-2', 'MATCH_PROFILE', 'MATCH', [createBranch('MATCH')]),
        wrapper('match-2', 'MATCH_PROFILE', 'NON_MATCH', [
          wrapper('match-1', 'MATCH_PROFILE', 'MATCH', [createBranch('MATCH')]),
        ]),
      ])];
    };
    const unlinkRepeatedChild = async buttonIndex => {
      const rendered = renderTree(createRepeatedTree());

      expect(rendered.container.querySelectorAll('[data-test-profile-branch]')).toHaveLength(10);

      await unlink(rendered, buttonIndex);

      await waitFor(() => expect(rendered.onLink).toHaveBeenCalled());

      return {
        remaining: toKeys(rendered.onLink.mock.calls.at(-1)[0]),
        rendered,
      };
    };

    it('should keep the relation of the second occurrence when child is unlinked from the first repeated parent', async () => {
      // button 4 is "action-2" under the first "match-3"
      const { remaining, rendered } = await unlinkRepeatedChild(4);

      expect(remaining).toEqual([
        'null>match-1:undefined',
        'match-1>match-2:MATCH',
        'match-2>match-3:MATCH',
        'match-3>action-1:MATCH',
        'match-1>match-2:NON_MATCH',
        'match-2>match-1:MATCH',
        'match-1>match-3:MATCH',
        'match-3>action-1:MATCH',
        'match-3>action-2:MATCH',
      ]);
      expect(rendered.container.querySelectorAll('[data-test-profile-branch]')).toHaveLength(9);
    });

    it('should keep the relation of the first occurrence when child is unlinked from the second repeated parent', async () => {
      // button 9 is "action-2" under the second "match-3"
      const { remaining, rendered } = await unlinkRepeatedChild(9);

      expect(remaining).toEqual([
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
      expect(rendered.container.querySelectorAll('[data-test-profile-branch]')).toHaveLength(9);
    });

    it('should not leave child relations behind when a profile with children is unlinked', async () => {
      const tree = [wrapper('match-1', 'MATCH_PROFILE', null, [
        wrapper('match-2', 'MATCH_PROFILE', 'MATCH', [wrapper('action-1', 'ACTION_PROFILE', 'MATCH')]),
        wrapper('action-1', 'ACTION_PROFILE', 'NON_MATCH'),
      ])];
      const rendered = renderTree(tree);

      // 2nd unlink button is "match-2"
      await unlink(rendered, 1);

      await waitFor(() => expect(rendered.onLink).toHaveBeenCalled());

      expect(toKeys(rendered.onLink.mock.calls.at(-1)[0])).toEqual([
        'null>match-1:undefined',
        'match-1>action-1:NON_MATCH',
      ]);
    });

    it('should unlink the clicked row when the same profile is listed twice in one section', async () => {
      const first = wrapper('action-1', 'ACTION_PROFILE', null);
      const second = wrapper('action-1', 'ACTION_PROFILE', null);
      const rendered = renderTree([first, second]);

      await unlink(rendered, 1);

      await waitFor(() => expect(rendered.onLink).toHaveBeenCalled());

      expect(rendered.store.getState()[STATE_MANAGEMENT.REDUCER].profileTreeData).toHaveLength(1);
      expect(rendered.store.getState()[STATE_MANAGEMENT.REDUCER].profileTreeData[0]).toBe(first);
      expect(toKeys(rendered.onLink.mock.calls.at(-1)[0])).toEqual(['null>action-1:undefined']);
    });
  });

  it('should be rendered', async () => {
    global.fetch.mockReturnValue({
      ok: true,
      json: async () => ({
        id: 'testId',
        profileId: 'testProfileId',
        content: {
          id: 'testContentId',
          name: 'test name',
          metadata: {
            createdDate: '2023-04-06T08:55:23.034+00:00',
            createdByUserId: 'fed7855f-c3c1-54ea-acc1-0a62cb1d15d3',
            updatedByUserId: 'fed7855f-c3c1-54ea-acc1-0a62cb1d15d3',
            updatedDate: '2023-04-06T08:55:23.034+00:00',
          },
        }
      }),
    });

    const { findAllByText } = renderProfileTree(profileTreeProps({
      allowUnlink: true,
      allowDelete: false,
    }));

    await act(() => Pluggable.mock.calls[0][0].onLink([{
      content: {
        id: 'testId',
        metadata: {},
        userInfo: {},
      },
    }]));

    await waitFor(() => expect(findAllByText('Match profile: "testName"')).toBeDefined());
  });
});
