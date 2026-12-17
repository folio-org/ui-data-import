import React, { Component } from 'react';
import PropTypes from 'prop-types';
import {
  Field,
  useForm,
  useFormState,
} from 'react-final-form';
import {
  FormattedMessage,
  injectIntl,
} from 'react-intl';
import { flow } from 'lodash';

import {
  TitleManager,
  withStripes,
} from '@folio/stripes/core';
import { ControlledVocab } from '@folio/stripes/smart-components';
import { TextField } from '@folio/stripes/components';

import {
  MARC_FIELD_PROTECTION_SOURCE,
  permissions,
} from '../../utils';

export const DISABLED_FOR_PROTECTING_FIELDS = ['Leader', 'LDR', '001', '002', '003', '004', '005', '009'];
export const DISABLED_FOR_SUBFIELD_AND_INDICATORS_FIELDS = ['006', '007', '008'];
export const DISABLED_FOR_F_INDICATOR_FIELD = '999';

const validateField = value => {
  const checkFieldRange = () => {
    return value.length === 3 && parseInt(value, 10) <= 999;
  };

  if (value && DISABLED_FOR_PROTECTING_FIELDS.every(field => field !== value) && (checkFieldRange() || value === '*')) {
    return null;
  }

  return <FormattedMessage id="ui-data-import.validation.enterAsteriskOrOtherNumeric" />;
};
const validateAlphanumeric = value => {
  const pattern = /^[*\w]$/;

  if (!value || value.match(pattern)) {
    return null;
  }

  return <FormattedMessage id="ui-data-import.validation.enterAsteriskOrAlphanumeric" />;
};
const validateIndicator = (indicatorValue, fieldValue, indicator2Value) => {
  const checkFieldRange = () => {
    return parseInt(fieldValue, 10) >= 10 && parseInt(fieldValue, 10) <= 998;
  };

  if (checkFieldRange() && !indicatorValue) {
    return <FormattedMessage id="ui-data-import.validation.enterAsteriskOrAlphanumeric" />;
  }

  if (fieldValue === DISABLED_FOR_F_INDICATOR_FIELD && indicatorValue === 'f') {
    return <FormattedMessage id="ui-data-import.validation.enterOther" />;
  }

  if (fieldValue === DISABLED_FOR_F_INDICATOR_FIELD && indicatorValue === '*' && indicator2Value === '*') {
    return <FormattedMessage id="ui-data-import.validation.enterOther" />;
  }

  return validateAlphanumeric(indicatorValue);
};
const validateSubfield = (subfieldValue, fieldValue) => {
  let pattern = /^[*\w]$/;
  let errorMessage = <FormattedMessage id="ui-data-import.validation.enterAsteriskOrAlphanumeric" />;
  const isSubfieldRequired = DISABLED_FOR_SUBFIELD_AND_INDICATORS_FIELDS.every(field => field !== fieldValue);

  const checkFieldRange = () => {
    return parseInt(fieldValue, 10) >= 10 && parseInt(fieldValue, 10) <= 998;
  };

  if (checkFieldRange() && !subfieldValue) {
    return <FormattedMessage id="ui-data-import.validation.enterAsteriskOrAlphanumeric" />;
  }

  if (isSubfieldRequired && !subfieldValue) {
    return <FormattedMessage id="stripes-core.label.missingRequiredField" />;
  }

  if (subfieldValue && fieldValue === '*') {
    pattern = /^\w$/;
    errorMessage = <FormattedMessage id="ui-data-import.validation.valueType" />;
  }

  if (isSubfieldRequired && !subfieldValue.match(pattern)) {
    return errorMessage;
  }

  return null;
};
const validateData = (dataValue, fieldValue) => {
  const isAsteriskDisabled = DISABLED_FOR_SUBFIELD_AND_INDICATORS_FIELDS.some(field => field === fieldValue);

  if (isAsteriskDisabled && dataValue === '*') {
    return <FormattedMessage id="ui-data-import.validation.enterOther" />;
  }

  if (isAsteriskDisabled && !dataValue) {
    return <FormattedMessage id="stripes-core.label.missingRequiredField" />;
  }

  if (!dataValue) {
    return <FormattedMessage id="ui-data-import.validation.enterAsteriskOrOther" />;
  }

  return null;
};

const ResettingTextField = ({ input, ...rest }) => {
  const { batch, change } = useForm();

  const onChange = e => {
    input.onChange(e);

    const newValue = e?.target ? e.target.value : e;

    if (DISABLED_FOR_SUBFIELD_AND_INDICATORS_FIELDS.some(field => field === newValue)) {
      batch(() => {
        ['indicator1', 'indicator2', 'subfield', 'data'].forEach(name => change(`items[0].${name}`, ''));
      });
    }
  };

  return (
    <TextField
      {...rest}
      input={{ ...input, onChange }}
    />
  );
};

ResettingTextField.propTypes = { input: PropTypes.object.isRequired };

const DisableableTextField = ({
  name,
  placeholder,
  ...rest
}) => {
  const { values } = useFormState({ subscription: { values: true } });
  const disabled = DISABLED_FOR_SUBFIELD_AND_INDICATORS_FIELDS.some(field => field === values.items?.[0]?.field);

  return (
    <Field
      {...rest}
      name={name}
      component={TextField}
      marginBottom0
      fullWidth
      placeholder={placeholder}
      disabled={disabled}
    />
  );
};

DisableableTextField.propTypes = {
  name: PropTypes.string.isRequired,
  placeholder: PropTypes.string,
};

class MARCFieldProtectionComponent extends Component {
  static propTypes = {
    stripes: PropTypes.object.isRequired,
    intl: PropTypes.object.isRequired,
  };

  constructor(props) {
    super(props);
    this.connectedControlledVocab = props.stripes.connect(ControlledVocab);
    this.getFieldComponents = this.getFieldComponents.bind(this);
    this.validateFields = this.validateFields.bind(this);
  }

  suppressEdit = ({ source }) => source === MARC_FIELD_PROTECTION_SOURCE.SYSTEM.value;

  suppressDelete = ({ source }) => source === MARC_FIELD_PROTECTION_SOURCE.SYSTEM.value;

  getFieldComponents = () => {
    const disabledFieldElement = ({
      fieldProps,
      name,
    }) => (
      <DisableableTextField
        {...fieldProps}
        placeholder={name}
      />
    );

    const fieldElement = ({
      fieldProps,
      name,
    }) => (
      <Field
        {...fieldProps}
        component={ResettingTextField}
        marginBottom0
        fullWidth
        placeholder={name}
      />
    );

    return ({
      field: fieldElement,
      indicator1: disabledFieldElement,
      indicator2: disabledFieldElement,
      subfield: disabledFieldElement,
    });
  };

  validateFields = ({
    field,
    indicator1,
    indicator2,
    subfield,
    data,
  }) => ({
    field: validateField(field),
    indicator1: validateIndicator(indicator1, field, indicator2),
    indicator2: validateIndicator(indicator2, field, indicator1),
    subfield: validateSubfield(subfield, field),
    data: validateData(data, field),
  });

  render() {
    const {
      intl,
      stripes,
    } = this.props;

    const hasPerm = stripes.hasPerm(permissions.SETTINGS_MANAGE);

    const columnMapping = {
      field: <FormattedMessage id="ui-data-import.settings.marcFieldProtection.field" />,
      indicator1: <FormattedMessage id="ui-data-import.settings.marcFieldProtection.indicator1" />,
      indicator2: <FormattedMessage id="ui-data-import.settings.marcFieldProtection.indicator2" />,
      subfield: <FormattedMessage id="ui-data-import.settings.marcFieldProtection.subfield" />,
      data: <FormattedMessage id="ui-data-import.settings.marcFieldProtection.data" />,
      source: <FormattedMessage id="ui-data-import.settings.marcFieldProtection.source" />,
      actions: <FormattedMessage id="ui-data-import.settings.marcFieldProtection.actions" />,
    };
    const formatter = {
      source: ({ source }) => {
        const sourceLabelId = MARC_FIELD_PROTECTION_SOURCE[source]?.labelId;

        return sourceLabelId && <FormattedMessage id={sourceLabelId} />;
      },
    };
    const readOnlyFields = ['source'];
    const visibleFields = ['field', 'indicator1', 'indicator2', 'subfield', 'data', 'source'];
    const hiddenFields = ['numberOfObjects', 'lastUpdated'];
    const actionSuppressor = {
      edit: this.suppressEdit,
      delete: this.suppressDelete,
    };
    const itemTemplate = {
      indicator1: '*',
      indicator2: '*',
      subfield: '*',
      data: '*',
      source: 'USER',
    };

    return (
      <TitleManager
        page={intl.formatMessage({ id: 'ui-data-import.settings.dataImport.title' })}
        record={intl.formatMessage({ id: 'ui-data-import.settings.marcFieldProtection.title' })}
      >
        <this.connectedControlledVocab
          id="marc-field-protection"
          baseUrl="field-protection-settings/marc"
          records="marcFieldProtectionSettings"
          label={intl.formatMessage({ id: 'ui-data-import.settings.marcFieldProtection.title' })}
          translations={{
            cannotDeleteTermHeader: 'ui-data-import.settings.marcFieldProtection.cannotDeleteTermHeader',
            cannotDeleteTermMessage: 'ui-data-import.settings.marcFieldProtection.cannotDeleteTermMessage',
            deleteEntry: 'ui-data-import.settings.marcFieldProtection.deleteEntry',
            termDeleted: 'ui-data-import.settings.marcFieldProtection.termDeleted',
            termCreated: 'ui-data-import.settings.marcFieldProtection.termCreated',
            termUpdated: 'ui-data-import.settings.marcFieldProtection.termUpdated',
            termWillBeDeleted: 'ui-data-import.settings.marcFieldProtection.termWillBeDeleted',
          }}
          objectLabel={<FormattedMessage id="ui-data-import.settings.marcFieldProtection.title" />}
          listFormLabel={<FormattedMessage id="ui-data-import.settings.marcFieldProtection.listFormHeader" />}
          columnMapping={columnMapping}
          formatter={formatter}
          readOnlyFields={readOnlyFields}
          visibleFields={visibleFields}
          hiddenFields={hiddenFields}
          actionSuppressor={actionSuppressor}
          itemTemplate={itemTemplate}
          sortby="field"
          validate={this.validateFields}
          stripes={stripes}
          fieldComponents={this.getFieldComponents()}
          editable={hasPerm}
          formType="final-form"
        />
      </TitleManager>
    );
  }
}

export const MARCFieldProtection = flow([
  () => injectIntl(MARCFieldProtectionComponent),
  withStripes,
])();
